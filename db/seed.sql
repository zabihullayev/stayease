-- Plaintext passwords for these hashes are documented in the README.
-- total_price is the snapshot of nights x room type base_price.

INSERT INTO users (name, email, password_hash, role) VALUES
  ('Admin User', 'admin@stayease.test', '$2a$10$//2zkGHiUBWJLNj7KqM5GOzWeAM4nJbWAPlnKBk/6j6ab2.WOiFlO', 'admin'),
  ('Guest One', 'guest1@stayease.test', '$2a$10$FpiSiR8.JKAcq.4IUeLJGeEMHq2MBTWghDlHhxlu/YehVSUad0t3q', 'guest'),
  ('Guest Two', 'guest2@stayease.test', '$2a$10$8IuQkpwBItNkkmn8k40xGuAzOn0FM3uLL1KXrjbOh1RwCaKAM42WO', 'guest'),
  ('Guest Three', 'guest3@stayease.test', '$2a$10$Xa6dp9Dy0W43lmDPjs3BnuDV6fS7.vunFzGOg6GWgozSp4edggIOO', 'guest');

INSERT INTO room_types (name, description, base_price, capacity) VALUES
  ('Standard', 'A comfortable room with essential amenities.', 100.00, 2),
  ('Deluxe', 'A larger room with a sitting area.', 150.00, 3),
  ('Suite', 'A spacious suite with a separate living area.', 250.00, 4);

INSERT INTO amenities (name) VALUES
  ('Wi-Fi'),
  ('Air conditioning'),
  ('TV'),
  ('Work desk'),
  ('Mini bar'),
  ('Coffee maker'),
  ('Balcony'),
  ('Bathtub');

INSERT INTO rooms (room_number, room_type_id, floor, status)
SELECT v.room_number, rt.id, v.floor, v.status
FROM (
  VALUES
    ('201', 'Deluxe', 2, 'available'),
    ('202', 'Deluxe', 2, 'available'),
    ('203', 'Deluxe', 2, 'available'),
    ('204', 'Deluxe', 2, 'available'),
    ('205', 'Deluxe', 2, 'maintenance'),
    ('301', 'Suite', 3, 'available'),
    ('302', 'Suite', 3, 'available'),
    ('303', 'Suite', 3, 'available'),
    ('401', 'Standard', 4, 'available'),
    ('402', 'Standard', 4, 'available'),
    ('403', 'Standard', 4, 'available'),
    ('404', 'Standard', 4, 'available'),
    ('501', 'Deluxe', 5, 'available'),
    ('502', 'Deluxe', 5, 'available'),
    ('503', 'Deluxe', 5, 'available'),
    ('504', 'Deluxe', 5, 'available'),
    ('601', 'Standard', 6, 'available'),
    ('602', 'Standard', 6, 'available'),
    ('603', 'Standard', 6, 'available'),
    ('604', 'Standard', 6, 'available')
) AS v(room_number, type_name, floor, status)
JOIN room_types rt ON rt.name = v.type_name;

INSERT INTO room_type_amenities (room_type_id, amenity_id)
SELECT rt.id, a.id
FROM (
  VALUES
    ('Standard', 'Wi-Fi'),
    ('Standard', 'Air conditioning'),
    ('Standard', 'TV'),
    ('Standard', 'Work desk'),
    ('Deluxe', 'Wi-Fi'),
    ('Deluxe', 'Air conditioning'),
    ('Deluxe', 'TV'),
    ('Deluxe', 'Work desk'),
    ('Deluxe', 'Mini bar'),
    ('Deluxe', 'Coffee maker'),
    ('Suite', 'Wi-Fi'),
    ('Suite', 'Air conditioning'),
    ('Suite', 'TV'),
    ('Suite', 'Work desk'),
    ('Suite', 'Mini bar'),
    ('Suite', 'Coffee maker'),
    ('Suite', 'Balcony'),
    ('Suite', 'Bathtub')
) AS v(type_name, amenity_name)
JOIN room_types rt ON rt.name = v.type_name
JOIN amenities a ON a.name = v.amenity_name;

INSERT INTO bookings (user_id, room_id, check_in, check_out, guests, total_price, status)
SELECT u.id, r.id, v.check_in, v.check_out, v.guests, v.total_price, v.status
FROM (
  VALUES
    ('guest1@stayease.test', '101', CURRENT_DATE + 10, CURRENT_DATE + 13, 2, 300.00, 'confirmed'),
    ('guest2@stayease.test', '102', CURRENT_DATE + 2, CURRENT_DATE + 4, 1, 200.00, 'pending'),
    ('guest3@stayease.test', '201', CURRENT_DATE - 14, CURRENT_DATE - 11, 2, 450.00, 'completed'),
    ('guest1@stayease.test', '301', CURRENT_DATE + 20, CURRENT_DATE + 22, 2, 500.00, 'cancelled'),
    ('guest2@stayease.test', '103', CURRENT_DATE + 30, CURRENT_DATE + 32, 2, 200.00, 'confirmed')
) AS v(email, room_number, check_in, check_out, guests, total_price, status)
JOIN users u ON u.email = v.email
JOIN rooms r ON r.room_number = v.room_number;

INSERT INTO payments (booking_id, amount, method, status, paid_at)
SELECT b.id, v.amount, 'card', v.status, v.paid_at
FROM (
  VALUES
    ('101', 300.00, 'paid', NOW()),
    ('201', 450.00, 'paid', NOW() - INTERVAL '14 days'),
    ('301', 500.00, 'refunded', NOW() - INTERVAL '1 day'),
    ('103', 200.00, 'paid', NOW())
) AS v(room_number, amount, status, paid_at)
JOIN rooms r ON r.room_number = v.room_number
JOIN bookings b ON b.room_id = r.id;

INSERT INTO reviews (booking_id, user_id, room_id, rating, comment)
SELECT b.id, b.user_id, b.room_id, 5, 'Quiet room and an easy check-in.'
FROM bookings b
JOIN users u ON u.id = b.user_id
JOIN rooms r ON r.id = b.room_id
WHERE u.email = 'guest3@stayease.test'
  AND r.room_number = '201'
  AND b.status = 'completed';
