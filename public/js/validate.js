const Validate = {
  name(value) {
    const name = value.trim();
    if (!name) return 'Enter your name.';
    if (name.length > 80) return 'Name is too long.';
    return '';
  },

  email(value) {
    const email = value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) {
      return 'Enter a valid email address.';
    }
    return '';
  },

  password(value) {
    if (value.length < 8 || value.length > 72 || !/[a-z]/.test(value) || !/[A-Z]/.test(value) || !/[0-9]/.test(value)) {
      return 'Password must be at least 8 characters and include an upper case letter, a lower case letter, and a number.';
    }
    return '';
  },

  guests(value) {
    if (!/^\d+$/.test(String(value).trim())) return 'Enter the number of guests.';
    const guests = Number(value);
    if (guests < 1 || guests > 20) return 'Enter the number of guests.';
    return '';
  },

  dates(checkIn, checkOut) {
    if (!checkIn || !checkOut) return 'Enter both a check-in and a check-out date.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(checkIn) || !/^\d{4}-\d{2}-\d{2}$/.test(checkOut)) {
      return 'Enter a valid date.';
    }
    if (checkIn < UI.today()) return 'Check-in cannot be in the past.';
    if (checkOut <= checkIn) return 'Check-out must be after check-in.';
    return '';
  },
};
