export const CONNECTOR_TYPES = ['Type 2', 'CCS2', 'CHAdeMO', 'GB/T', 'Type 1'];
export const CHARGER_LEVELS = ['Level 2', 'DC Fast'];
export const DEFAULT_LEVEL = { 'Type 2': 'Level 2', 'Type 1': 'Level 2', CCS2: 'DC Fast', CHAdeMO: 'DC Fast', 'GB/T': 'DC Fast' };
export const AMENITIES = ['Wi-Fi', 'Restroom', 'Cafe', 'Parking', 'Shopping', 'Prayer Area', 'Waiting Lounge', 'CCTV', 'Restaurant', 'ATM'];
export const SLOT_STATUSES = ['available', 'occupied', 'maintenance', 'offline'];

/** Default map centre: Faisalabad, Punjab */
export const FAISALABAD = { lat: 31.4187, lng: 73.0791 };

export const BOOKING = { minMinutes: 30, maxMinutes: 240, stepMinutes: 15, maxDaysAhead: 14 };

export const TEAM = {
  university: 'Government College Women University Faisalabad (GCWUF)',
  department: 'Department of Information Technology',
  program: 'BS Information Technology, Session 2023–2027',
  supervisor: 'Mam Madiha Ramzan',
  members: [
    { name: 'Muskan Umer Khan', reg: '2023-GCWUF-0507', roll: '31' },
    { name: 'Maryam Hussain', reg: '2023-GCWUF-0479', roll: '03' },
  ],
};
