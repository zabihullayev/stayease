const rooms = require('../db/rooms');
const reviews = require('../db/reviews');
const audit = require('../db/audit');
const housekeeping = require('../housekeeping');
const { mapDbError } = require('../db/dbError');
const { httpError } = require('../middleware/httpError');

function roomFields(body) {
  return {
    roomNumber: body.roomNumber,
    roomTypeId: body.roomTypeId,
    floor: body.floor,
    status: body.status,
    imageUrl: body.imageUrl ?? null,
  };
}

async function listTypes(req, res) {
  res.status(200).json(await rooms.listTypes());
}

async function createType(req, res) {
  try {
    const roomType = await rooms.createType(req.valid.body);
    await audit.write(null, {
      userId: req.user.id,
      action: 'create',
      entity: 'room_type',
      entityId: roomType.id,
    });
    res.status(201).json(roomType);
  } catch (err) {
    throw mapDbError(err, { unique: 'A room type with that name already exists.' });
  }
}

async function updateType(req, res) {
  try {
    const roomType = await rooms.updateType(req.valid.params.id, req.valid.body);
    if (!roomType) {
      throw httpError(404, 'Room type not found.');
    }
    await audit.write(null, {
      userId: req.user.id,
      action: 'update',
      entity: 'room_type',
      entityId: roomType.id,
    });
    res.status(200).json(roomType);
  } catch (err) {
    if (err.status) {
      throw err;
    }
    throw mapDbError(err, { unique: 'A room type with that name already exists.' });
  }
}

async function removeType(req, res) {
  try {
    const removed = await rooms.deleteType(req.valid.params.id);
    if (!removed) {
      throw httpError(404, 'Room type not found.');
    }
    await audit.write(null, {
      userId: req.user.id,
      action: 'delete',
      entity: 'room_type',
      entityId: req.valid.params.id,
    });
    res.status(200).json({ ok: true });
  } catch (err) {
    if (err.status) {
      throw err;
    }
    throw mapDbError(err, { foreign: 'This room type is still used by rooms.' });
  }
}

async function listRooms(req, res) {
  await housekeeping.run();
  const includeUnavailable = req.user && req.user.role === 'admin' && req.valid.query.includeUnavailable === 'true';
  const result = await rooms.listRooms({
    checkIn: req.valid.query.checkIn,
    checkOut: req.valid.query.checkOut,
    guests: req.valid.query.guests,
    type: req.valid.query.type,
    amenity: req.valid.query.amenity,
    includeUnavailable,
  });
  res.status(200).json(result);
}

async function getRoom(req, res) {
  const room = await rooms.findRoom(req.valid.params.id);
  if (!room) {
    throw httpError(404, 'Room not found.');
  }
  res.status(200).json(room);
}

async function listReviews(req, res) {
  const room = await rooms.findRoom(req.valid.params.id);
  if (!room) {
    throw httpError(404, 'Room not found.');
  }
  res.status(200).json(await reviews.listByRoom(room.id));
}

async function createRoom(req, res) {
  try {
    const room = await rooms.createRoom(roomFields(req.valid.body));
    await audit.write(null, { userId: req.user.id, action: 'create', entity: 'room', entityId: room.id });
    res.status(201).json(room);
  } catch (err) {
    throw mapDbError(err, {
      unique: 'A room with that number already exists.',
      foreign: 'Choose a valid room type.',
    });
  }
}

async function updateRoom(req, res) {
  try {
    const room = await rooms.updateRoom(req.valid.params.id, roomFields(req.valid.body));
    if (!room) {
      throw httpError(404, 'Room not found.');
    }
    await audit.write(null, { userId: req.user.id, action: 'update', entity: 'room', entityId: room.id });
    res.status(200).json(room);
  } catch (err) {
    if (err.status) {
      throw err;
    }
    throw mapDbError(err, {
      unique: 'A room with that number already exists.',
      foreign: 'Choose a valid room type.',
    });
  }
}

async function removeRoom(req, res) {
  try {
    const removed = await rooms.deleteRoom(req.valid.params.id);
    if (!removed) {
      throw httpError(404, 'Room not found.');
    }
    await audit.write(null, { userId: req.user.id, action: 'delete', entity: 'room', entityId: req.valid.params.id });
    res.status(200).json({ ok: true });
  } catch (err) {
    if (err.status) {
      throw err;
    }
    throw mapDbError(err, { foreign: 'This room has bookings and cannot be deleted.' });
  }
}

// The file type is taken from the first bytes of the file, never from the
// Content-Type header, so a script renamed to .jpg is still rejected.
function detectImageType(data) {
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
    return 'image/jpeg';
  }
  if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }
  if (data.length >= 12 && data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

async function uploadImage(req, res) {
  const data = req.body;
  if (!Buffer.isBuffer(data) || data.length === 0) {
    throw httpError(415, 'Upload a JPEG, PNG or WebP picture.');
  }
  const mimeType = detectImageType(data);
  if (!mimeType) {
    throw httpError(415, 'Upload a JPEG, PNG or WebP picture.');
  }
  const saved = await rooms.saveImage(req.valid.params.id, mimeType, data);
  if (!saved) {
    throw httpError(404, 'Room not found.');
  }
  await audit.write(null, { userId: req.user.id, action: 'update', entity: 'room_image', entityId: req.valid.params.id });
  res.status(200).json(await rooms.findRoom(req.valid.params.id));
}

async function getImage(req, res) {
  const image = await rooms.findImage(req.valid.params.id);
  if (!image) {
    throw httpError(404, 'This room has no uploaded picture.');
  }
  // The URL carries ?v=<upload time>, so a new upload gets a new URL and the
  // old one can be cached for a long time by the browser and Vercel's CDN.
  res.set('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable');
  res.type(image.mimeType).send(image.data);
}

async function removeImage(req, res) {
  const removed = await rooms.deleteImage(req.valid.params.id);
  if (!removed) {
    throw httpError(404, 'This room has no uploaded picture.');
  }
  await audit.write(null, { userId: req.user.id, action: 'delete', entity: 'room_image', entityId: req.valid.params.id });
  res.status(200).json(await rooms.findRoom(req.valid.params.id));
}

module.exports = {
  uploadImage,
  getImage,
  removeImage,
  listTypes,
  createType,
  updateType,
  removeType,
  listRooms,
  getRoom,
  listReviews,
  createRoom,
  updateRoom,
  removeRoom,
};
