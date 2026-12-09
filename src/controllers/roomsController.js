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

module.exports = {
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
