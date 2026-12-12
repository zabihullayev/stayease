const pool = require('./pool');

function dbOf(client) {
  return client || pool;
}

function mapType(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    basePrice: row.base_price,
    capacity: row.capacity,
    amenities: Array.isArray(row.amenities) ? row.amenities : [],
  };
}

function mapRoom(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    roomNumber: row.room_number,
    floor: row.floor,
    status: row.status,
    imageUrl: row.image_version ? `/api/rooms/${row.id}/image?v=${row.image_version}` : row.image_url,
    hasUpload: Boolean(row.image_version),
    roomTypeId: row.room_type_id,
    typeName: row.type_name,
    description: row.description,
    basePrice: row.base_price,
    capacity: row.capacity,
    amenities: Array.isArray(row.amenities) ? row.amenities : [],
    reviewCount: Number(row.review_count || 0),
    averageRating: Number(row.review_count) > 0 ? row.average_rating : null,
  };
}

const ROOM_SELECT = `
  SELECT r.id, r.room_number, r.floor, r.status, r.image_url, r.room_type_id,
         rt.name AS type_name, rt.description, rt.base_price, rt.capacity,
         COALESCE(json_agg(a.name ORDER BY a.name) FILTER (WHERE a.name IS NOT NULL), '[]'::json) AS amenities,
         (SELECT COUNT(*)::int FROM reviews rv WHERE rv.room_id = r.id) AS review_count,
         (SELECT ROUND(AVG(rv.rating)::numeric, 1) FROM reviews rv WHERE rv.room_id = r.id) AS average_rating,
         (SELECT FLOOR(EXTRACT(EPOCH FROM ri.updated_at) * 1000)::bigint FROM room_images ri WHERE ri.room_id = r.id) AS image_version
  FROM rooms r
  JOIN room_types rt ON rt.id = r.room_type_id
  LEFT JOIN room_type_amenities rta ON rta.room_type_id = rt.id
  LEFT JOIN amenities a ON a.id = rta.amenity_id
`;

async function listTypes() {
  const result = await pool.query(`
    SELECT rt.id, rt.name, rt.description, rt.base_price, rt.capacity,
           COALESCE(json_agg(a.name ORDER BY a.name) FILTER (WHERE a.name IS NOT NULL), '[]'::json) AS amenities
    FROM room_types rt
    LEFT JOIN room_type_amenities rta ON rta.room_type_id = rt.id
    LEFT JOIN amenities a ON a.id = rta.amenity_id
    GROUP BY rt.id
    ORDER BY rt.base_price, rt.name
  `);
  return result.rows.map(mapType);
}

async function listRooms({ checkIn, checkOut, guests, type, amenity, includeUnavailable }) {
  const params = [];
  const where = [];
  const add = (value) => {
    params.push(value);
    return `$${params.length}`;
  };

  if (!includeUnavailable) {
    where.push(`r.status = 'available'`);
  }
  if (guests != null) {
    where.push(`rt.capacity >= ${add(guests)}`);
  }
  if (type) {
    where.push(`lower(rt.name) = lower(${add(type)})`);
  }
  if (amenity && amenity.length) {
    amenity.forEach((name) => {
      where.push(`EXISTS (
        SELECT 1 FROM room_type_amenities rta_f
        JOIN amenities a_f ON a_f.id = rta_f.amenity_id
        WHERE rta_f.room_type_id = rt.id
          AND lower(a_f.name) = lower(${add(name)})
      )`);
    });
  }
  if (!includeUnavailable && checkIn && checkOut) {
    const start = add(checkIn);
    const end = add(checkOut);
    where.push(`NOT EXISTS (
      SELECT 1 FROM bookings b
      WHERE b.room_id = r.id
        AND b.status IN ('pending', 'confirmed')
        AND daterange(b.check_in, b.check_out, '[)') && daterange(${start}::date, ${end}::date, '[)')
    )`);
  }

  const sql = `
    ${ROOM_SELECT}
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    GROUP BY r.id, rt.id
    ORDER BY rt.base_price, r.room_number
  `;
  const result = await pool.query(sql, params);
  return result.rows.map(mapRoom);
}

async function findRoom(id, client) {
  const result = await dbOf(client).query(
    `${ROOM_SELECT} WHERE r.id = $1 GROUP BY r.id, rt.id`,
    [id]
  );
  return mapRoom(result.rows[0]);
}

async function createRoom(fields, client) {
  const result = await dbOf(client).query(
    `INSERT INTO rooms (room_number, room_type_id, floor, status, image_url)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [fields.roomNumber, fields.roomTypeId, fields.floor, fields.status, fields.imageUrl]
  );
  return findRoom(result.rows[0].id, client);
}

async function updateRoom(id, fields, client) {
  const result = await dbOf(client).query(
    `UPDATE rooms
     SET room_number = $1, room_type_id = $2, floor = $3, status = $4, image_url = $5
     WHERE id = $6
     RETURNING id`,
    [fields.roomNumber, fields.roomTypeId, fields.floor, fields.status, fields.imageUrl, id]
  );
  if (!result.rows[0]) {
    return null;
  }
  return findRoom(id, client);
}

async function deleteRoom(id, client) {
  const result = await dbOf(client).query('DELETE FROM rooms WHERE id = $1 RETURNING id', [id]);
  return result.rowCount > 0;
}

async function saveImage(roomId, mimeType, data, client) {
  const result = await dbOf(client).query(
    `INSERT INTO room_images (room_id, mime_type, data, updated_at)
     SELECT id, $2, $3, NOW() FROM rooms WHERE id = $1
     ON CONFLICT (room_id) DO UPDATE
       SET mime_type = EXCLUDED.mime_type, data = EXCLUDED.data, updated_at = NOW()
     RETURNING room_id`,
    [roomId, mimeType, data]
  );
  return result.rowCount > 0;
}

async function findImage(roomId) {
  const result = await pool.query(
    'SELECT mime_type, data FROM room_images WHERE room_id = $1',
    [roomId]
  );
  return result.rows[0] ? { mimeType: result.rows[0].mime_type, data: result.rows[0].data } : null;
}

async function deleteImage(roomId, client) {
  const result = await dbOf(client).query('DELETE FROM room_images WHERE room_id = $1', [roomId]);
  return result.rowCount > 0;
}

async function createType(fields, client) {
  const result = await dbOf(client).query(
    `INSERT INTO room_types (name, description, base_price, capacity)
     VALUES ($1, $2, $3, $4)
     RETURNING id, name, description, base_price, capacity`,
    [fields.name, fields.description, fields.basePrice, fields.capacity]
  );
  return mapType({ ...result.rows[0], amenities: [] });
}

async function updateType(id, fields, client) {
  const result = await dbOf(client).query(
    `UPDATE room_types
     SET name = $1, description = $2, base_price = $3, capacity = $4
     WHERE id = $5
     RETURNING id`,
    [fields.name, fields.description, fields.basePrice, fields.capacity, id]
  );
  if (!result.rows[0]) {
    return null;
  }
  const types = await listTypes();
  return types.find((type) => type.id === id) || null;
}

async function deleteType(id, client) {
  const result = await dbOf(client).query('DELETE FROM room_types WHERE id = $1 RETURNING id', [id]);
  return result.rowCount > 0;
}

module.exports = {
  listTypes,
  listRooms,
  findRoom,
  createRoom,
  updateRoom,
  deleteRoom,
  saveImage,
  findImage,
  deleteImage,
  createType,
  updateType,
  deleteType,
};
