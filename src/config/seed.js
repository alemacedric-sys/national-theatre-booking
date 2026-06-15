require('dotenv').config();
const bcrypt = require('bcryptjs');
const {
  sequelize,
  User,
  Seat,
  Event,
  Show,
  Reservation,
  ReservationSeat,
  Payment,
} = require('../models');

// Theatre layout: rows A-J (10 rows), 12 seats each = 120 seats
// Row A-B: VIP, C-F: Regular, G-J: Balcony
const ROWS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];
const SEATS_PER_ROW = 12;

function categoryForRow(row) {
  if (['A', 'B'].includes(row)) return { category: 'VIP', multiplier: 1.5 };
  if (['G', 'H', 'I', 'J'].includes(row)) return { category: 'Balcony', multiplier: 0.8 };
  return { category: 'Regular', multiplier: 1.0 };
}

async function seed() {
  console.log('Syncing database...');
  await sequelize.sync({ force: true });

  console.log('Seeding users...');
  const passwordHash = await bcrypt.hash('Password123!', 10);

  const admin = await User.create({
    name: 'Grace Admin',
    email: 'admin@nationaltheatre.ug',
    password_hash: passwordHash,
    role: 'admin',
  });

  const manager = await User.create({
    name: 'Moses Manager',
    email: 'manager@nationaltheatre.ug',
    password_hash: passwordHash,
    role: 'manager',
  });

  const customer1 = await User.create({
    name: 'Elijah Customer',
    email: 'customer1@example.com',
    password_hash: passwordHash,
    role: 'customer',
  });

  const customer2 = await User.create({
    name: 'Sarah Customer',
    email: 'customer2@example.com',
    password_hash: passwordHash,
    role: 'customer',
  });

  console.log('Seeding seat layout (120 seats)...');
  const seatRecords = [];
  for (const row of ROWS) {
    const { category, multiplier } = categoryForRow(row);
    for (let num = 1; num <= SEATS_PER_ROW; num++) {
      seatRecords.push({
        row_label: row,
        seat_number: num,
        category,
        price_multiplier: multiplier,
      });
    }
  }
  await Seat.bulkCreate(seatRecords);
  const allSeats = await Seat.findAll({ order: [['row_label', 'ASC'], ['seat_number', 'ASC']] });

  console.log('Seeding events...');
  const event1 = await Event.create({
    title: 'The Lion and the Jewel',
    description: 'A classic Wole Soyinka play performed by the National Theatre repertory company.',
    poster_url: '/images/posters/lion-jewel.jpg',
    created_by: admin.id,
  });

  const event2 = await Event.create({
    title: 'Kampala Cultural Night',
    description: 'An evening of traditional dance, drumming, and spoken word from across Uganda.',
    poster_url: '/images/posters/cultural-night.jpg',
    created_by: admin.id,
  });

  const event3 = await Event.create({
    title: 'Beautiful Ashes - The Musical',
    description: 'An original Ugandan musical exploring resilience and hope.',
    poster_url: '/images/posters/beautiful-ashes.jpg',
    created_by: manager.id,
  });

  console.log('Seeding shows...');
  const now = new Date();
  const inDays = (d) => new Date(now.getTime() + d * 24 * 60 * 60 * 1000);

  const show1 = await Show.create({
    event_id: event1.id,
    date_time: inDays(3),
    base_price: 25000,
    status: 'scheduled',
  });

  const show2 = await Show.create({
    event_id: event1.id,
    date_time: inDays(4),
    base_price: 25000,
    status: 'scheduled',
  });

  const show3 = await Show.create({
    event_id: event2.id,
    date_time: inDays(7),
    base_price: 15000,
    status: 'scheduled',
  });

  const show4 = await Show.create({
    event_id: event3.id,
    date_time: inDays(10),
    base_price: 35000,
    status: 'scheduled',
  });

  // A past show, for analytics history
  const show5 = await Show.create({
    event_id: event3.id,
    date_time: inDays(-5),
    base_price: 35000,
    status: 'completed',
  });

  console.log('Seeding sample reservations + payments...');

  // Helper: get seat by row/number
  const seatByLabel = (row, num) =>
    allSeats.find((s) => s.row_label === row && s.seat_number === num);

  async function createBooking({ user, show, seatRefs, status, paymentStatus }) {
    const seats = seatRefs.map(([row, num]) => seatByLabel(row, num));
    const total = seats.reduce(
      (sum, s) => sum + Number(show.base_price) * Number(s.price_multiplier),
      0
    );

    const reservation = await Reservation.create({
      user_id: user.id,
      show_id: show.id,
      status,
      total_amount: total,
    });

    for (const seat of seats) {
      await ReservationSeat.create({
        reservation_id: reservation.id,
        seat_id: seat.id,
        show_id: show.id,
        price: Number(show.base_price) * Number(seat.price_multiplier),
      });
    }

    if (paymentStatus) {
      await Payment.create({
        reservation_id: reservation.id,
        amount: total,
        method: 'mobile_money',
        status: paymentStatus,
        paid_at: paymentStatus === 'completed' ? new Date() : null,
      });
    }

    return reservation;
  }

  // Confirmed booking for show1 (customer1) - VIP seats
  await createBooking({
    user: customer1,
    show: show1,
    seatRefs: [['A', 1], ['A', 2]],
    status: 'confirmed',
    paymentStatus: 'completed',
  });

  // Held booking for show1 (customer2) - Regular seats, not yet paid
  await createBooking({
    user: customer2,
    show: show1,
    seatRefs: [['C', 5]],
    status: 'held',
    paymentStatus: 'pending',
  });

  // Confirmed booking for show4 (customer2)
  await createBooking({
    user: customer2,
    show: show4,
    seatRefs: [['B', 1], ['B', 2], ['B', 3]],
    status: 'confirmed',
    paymentStatus: 'completed',
  });

  // Past show5 - completed bookings for analytics
  await createBooking({
    user: customer1,
    show: show5,
    seatRefs: [['A', 5], ['A', 6], ['C', 1], ['C', 2]],
    status: 'confirmed',
    paymentStatus: 'completed',
  });

  await createBooking({
    user: customer2,
    show: show5,
    seatRefs: [['G', 1], ['G', 2]],
    status: 'confirmed',
    paymentStatus: 'completed',
  });

  console.log('Seeding complete.');
  console.log('---');
  console.log('Login credentials (all use password: Password123!)');
  console.log(`Admin:    ${admin.email}`);
  console.log(`Manager:  ${manager.email}`);
  console.log(`Customer: ${customer1.email}`);
  console.log(`Customer: ${customer2.email}`);
  console.log('---');

  await sequelize.close();
}

seed().catch((err) => {
  console.error('Seeding failed:', err);
  process.exit(1);
});
