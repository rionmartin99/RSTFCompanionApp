/*
 * ============================================================================
 * CHANGE LOG (Max 5 entries — newest on top, oldest removed when > 5)
 * v2.15.0 | December 8, 2026, 12:49 PM | [New Feature] Added default Day 1 & Day 2 venue check-in code placeholders and Raffle configuration defaults in DEFAULT_SETTINGS.
 * v2.9.0 | December 3, 2026, 03:15 PM | [New Feature / Fix] Removed CHAT_HASHTAGS, added 10 Myna MASCOT_STICKERS for Public Chat, and updated help channel topic to reference @Myna.
 * v2.7.2 | December 3, 2026, 01:37 PM | [Fix] Configured live Google Apps Script Web App URL in RSTF_CONFIG.apiUrl so all devices sync Public Chat, Email Verification, Check-In, Exhibits, and Merch.
 * v2.7.1 | December 3, 2026, 01:32 PM | [New Feature / Fix] Added EXHIBIT_CATEGORY_CODES (LS-I through SIE-T) with Full Category Name + Participation Type and set RSTF_CONFIG.deploymentMode = 'production'.
 * v2.7.0 | December 3, 2026, 01:20 PM | [Fix / New Feature] Switched default logoUrl and bannerUrl to compressed WebP assets for faster initial load.
 * ============================================================================
 */
(function (global) {
  'use strict';

  // REQUIRED FOR MULTI-DEVICE DEPLOYMENT: Paste your deployed Google Apps Script Web App (/exec) URL in apiUrl
  // so Public Chat, Email Verification, Check-In, Exhibits, and Merch sync across all attendees' devices.
  global.RSTF_CONFIG = global.RSTF_CONFIG || {
    deploymentMode: 'production',
    apiUrl: 'https://script.google.com/macros/s/AKfycbyheKvSxLXgbPn0boBfoYQgEdwjzWFUBYVXIySrjW4-AZcBJaoHYcHFQXs0oZhdt2e7/exec',
    pollIntervalMs: 15000
  };

  const DEFAULT_SETTINGS = {
    appActive: true,
    maintenanceTitle: '2026 RSTF App Temporarily Paused',
    maintenanceMessage: 'The 2026 Regional Science & Technology Fair companion portal is undergoing scheduled updates by the Kidapawan Secretariat. Please check back shortly.',
    chatEnabled: true,
    chatBotEnabled: true,
    announcementsBanner: '',
    venueCheckinCode: 'RSTF2026-KIDAPAWAN-CHECKIN',
    venueCheckinCodeDay1: 'RSTF2026-KIDAPAWAN-DAY1',
    venueCheckinCodeDay2: 'RSTF2026-KIDAPAWAN-DAY2',
    activeAttendanceDay: 'auto',
    attendanceEnabled: true,
    raffleEnabled: true,
    raffleWinRate: 0.10,
    raffleMaxPrice: 50,
    gcashName: '2026 RSTF Kidapawan Secretariat',
    gcashNumber: 'To be announced',
    gcashQrUrl: '',
    logoUrl: './LOGO%20(WITH%20SEALS).webp',
    bannerUrl: './Tarpaulin.webp'
  };

  const EVENT_META = {
    title: '2026 Regional Science & Technology Fair',
    shortTitle: '2026 RSTF',
    subtitle: 'SOCCSKSARGEN — Region XII',
    dates: 'December 12–13, 2026',
    location: 'Kidapawan City, Cotabato',
    venueName: 'Kidapawan City Gymnasium & Convention Grounds',
    host: 'Schools Division of Kidapawan City',
    theme: 'Sustaining Innovation, Empowering Youth for a Resilient SOCCSKSARGEN',
    seals: [
      {
        name: 'Bagong Pilipinas',
        role: 'National Governance Branding',
        desc: 'Official Philippine national campaign emblem supporting youth STEM excellence.'
      },
      {
        name: 'Department of Education (DepEd)',
        role: 'National Policy & Curriculum',
        desc: 'Spearheading the National Science & Technology Fair pathway for student researchers.'
      },
      {
        name: 'DepEd SOCCSKSARGEN (Region XII)',
        role: 'Regional Organizer',
        desc: 'Organizational, Nurturing, and Engaging regional stewardship across 8 Schools Divisions.'
      },
      {
        name: 'SDO Kidapawan City',
        role: '2026 Host Division',
        desc: 'City of Springs & Highland Biodiversity welcoming regional delegates and guests.'
      }
    ]
  };

  const SCHEDULE = [];

  const EXHIBITS = [];

  const UNIT_LOGOS = [
    { id: 'unit-off-1', name: 'Bagong Pilipinas', unitType: 'official', zone: 'National Emblem', projects: 0, delegates: 0, badge: 'PH', color: '#2563eb', logoUrl: '' },
    { id: 'unit-off-2', name: 'Department of Education', unitType: 'official', zone: 'DepEd National', projects: 0, delegates: 0, badge: 'DEPED', color: '#dc2626', logoUrl: '' },
    { id: 'unit-off-3', name: 'DepEd SOCCSKSARGEN', unitType: 'official', zone: 'Region XII', projects: 0, delegates: 0, badge: 'REG12', color: '#7c3aed', logoUrl: '' },
    { id: 'unit-off-4', name: 'DepEd Kidapawan City', unitType: 'official', zone: '2026 Host Division', projects: 0, delegates: 0, badge: 'HOST', color: '#f59e0b', logoUrl: '' },
    { id: 'unit-div-2', name: 'General Santos City', unitType: 'division', zone: 'Region XII Schools Division', projects: 0, delegates: 0, badge: 'GSC', color: '#38bdf8', logoUrl: '' },
    { id: 'unit-div-3', name: 'Koronadal City', unitType: 'division', zone: 'Region XII Schools Division', projects: 0, delegates: 0, badge: 'KOR', color: '#a855f7', logoUrl: '' },
    { id: 'unit-div-4', name: 'South Cotabato', unitType: 'division', zone: 'Region XII Schools Division', projects: 0, delegates: 0, badge: 'SOC', color: '#10b981', logoUrl: '' },
    { id: 'unit-div-5', name: 'Cotabato', unitType: 'division', zone: 'Region XII Schools Division', projects: 0, delegates: 0, badge: 'COT', color: '#f97316', logoUrl: '' },
    { id: 'unit-div-6', name: 'Sultan Kudarat', unitType: 'division', zone: 'Region XII Schools Division', projects: 0, delegates: 0, badge: 'SKD', color: '#14b8a6', logoUrl: '' },
    { id: 'unit-div-7', name: 'Tacurong City', unitType: 'division', zone: 'Region XII Schools Division', projects: 0, delegates: 0, badge: 'TAC', color: '#6366f1', logoUrl: '' },
    { id: 'unit-div-8', name: 'Sarangani', unitType: 'division', zone: 'Region XII Schools Division', projects: 0, delegates: 0, badge: 'SAR', color: '#ec4899', logoUrl: '' }
  ];

  const DIVISIONS = UNIT_LOGOS;

  const MAP_DATA = {
    venue: {
      title: 'Kidapawan City RSTF Venue Grounds',
      subtitle: 'Interactive Indoor & Courtyard Wayfinder',
      defaultFrom: 'main-gate',
      nodes: [
        {
          id: 'main-gate',
          name: 'Main Gate & Registration Desk',
          shortName: 'Main Gate',
          category: 'entrance',
          x: 130,
          y: 452,
          zone: 'South Entrance Plaza',
          hours: '7:00 AM – 6:30 PM',
          description: 'Primary visitor check-in, QR badge verification, delegate kit pickup, and shuttle drop-off bay.',
          accessibility: 'Step-free ramp, priority lane & tactile paving',
          googleMapsQuery: 'Kidapawan+City+Gymnasium+Cotabato'
        },
        {
          id: 'first-aid',
          name: 'Medical, First Aid & Info Desk',
          shortName: 'First Aid & Info',
          category: 'service',
          x: 295,
          y: 452,
          zone: 'South Concourse',
          hours: '7:00 AM – 7:00 PM',
          description: '24/7 fair nursing team, CDRRMO standby medics, lost & found counter, and printed venue maps.',
          accessibility: 'Wheelchair loan & quiet cooling bay available',
          googleMapsQuery: 'Kidapawan+City+Hall+Cotabato'
        },
        {
          id: 'plenary-stage',
          name: 'Main Plenary Stage & Gymnasium',
          shortName: 'Plenary Stage',
          category: 'stage',
          x: 450,
          y: 128,
          zone: 'Central Grand Dome',
          hours: '8:00 AM – 6:00 PM',
          description: 'Opening ceremonies, Regional STEM Congress, live broadcast desk, and Grand Awarding Stage.',
          accessibility: 'Front-row wheelchair seating & sign-language screen',
          googleMapsQuery: 'Kidapawan+City+Gymnasium+Cotabato'
        },
        {
          id: 'life-sci-hall',
          name: 'Hall A: Life & Agricultural Sciences',
          shortName: 'Hall A · Life Sci',
          category: 'exhibit',
          x: 162,
          y: 238,
          zone: 'West Wing',
          hours: '8:30 AM – 5:30 PM',
          description: 'Booths A-01 to A-18 featuring biology, agriculture, biodiversity, and bio-medical innovations.',
          accessibility: 'Wide 2.4m aisles, ground-level access',
          googleMapsQuery: 'Kidapawan+City+Convention+Center'
        },
        {
          id: 'phys-sci-hall',
          name: 'Hall B: Physical Sciences & Energy',
          shortName: 'Hall B · Phys Sci',
          category: 'exhibit',
          x: 248,
          y: 113,
          zone: 'Northwest Wing',
          hours: '8:30 AM – 5:30 PM',
          description: 'Booths B-01 to B-16 covering renewable energy, material engineering, chemistry, and water purification.',
          accessibility: 'Ground-level, low-glare booth lighting',
          googleMapsQuery: 'Kidapawan+City+Convention+Center'
        },
        {
          id: 'robotics-arena',
          name: 'Hall C: Robotics & Intelligent Machines',
          shortName: 'Hall C · Robotics',
          category: 'exhibit',
          x: 658,
          y: 113,
          zone: 'Northeast Wing',
          hours: '8:30 AM – 5:30 PM',
          description: 'Live testing mat, autonomous drone cage, and Booths C-01 to C-16 for robotics & embedded AI.',
          accessibility: 'Safety barriers & high-contrast arena floor',
          googleMapsQuery: 'Kidapawan+City+Gymnasium+Cotabato'
        },
        {
          id: 'stem-pavilion',
          name: 'Hall D: Math & STEM Innovation Expo',
          shortName: 'Hall D · STEM Expo',
          category: 'exhibit',
          x: 750,
          y: 258,
          zone: 'East Wing',
          hours: '8:30 AM – 5:30 PM',
          description: 'Booths D-01 to D-18 for computational modeling, community prototypes, and People’s Choice kiosks.',
          accessibility: 'Ground-level paved pavilion',
          googleMapsQuery: 'Kidapawan+City+Gymnasium+Cotabato'
        },
        {
          id: 'judging-room',
          name: 'Judging & Secretariat Conference Hub',
          shortName: 'Judging Hub',
          category: 'service',
          x: 450,
          y: 292,
          zone: 'Central Atrium',
          hours: '7:30 AM – 6:00 PM',
          description: 'Oral defense rooms, Regional Screening Committee, official press desk, and score tabulation center.',
          accessibility: 'Quiet zone, elevator & ramp access',
          googleMapsQuery: 'Kidapawan+City+Gymnasium+Cotabato'
        },
        {
          id: 'food-court',
          name: 'Kidapawan Culinary & Fruit Pavilion',
          shortName: 'Food & Fruit Hub',
          category: 'food',
          x: 700,
          y: 440,
          zone: 'Southeast Courtyard',
          hours: '7:00 AM – 7:30 PM',
          description: 'Halal-certified food stalls, Kidapawan durian/mangosteen tasting booths, hydration stations, and shaded tables.',
          accessibility: 'Open paved courtyard with shaded seating',
          googleMapsQuery: 'Kidapawan+City+Plaza+Cotabato'
        },
        {
          id: 'restrooms',
          name: 'Comfort Rooms & Charging Lounge',
          shortName: 'CR & Charging',
          category: 'service',
          x: 455,
          y: 452,
          zone: 'South Central Arcade',
          hours: '6:30 AM – 7:30 PM',
          description: 'Clean restrooms, free high-speed event Wi-Fi hotspot, water refill tanks, and 40-port device charging bar.',
          accessibility: 'PWD-accessible stalls & baby-care station',
          googleMapsQuery: 'Kidapawan+City+Gymnasium+Cotabato'
        }
      ],
      waypoints: [
        { id: 'wp-sw', x: 245, y: 310, label: 'West Walkway Junction' },
        { id: 'wp-nw', x: 350, y: 215, label: 'Northwest Arcade' },
        { id: 'wp-ne', x: 560, y: 215, label: 'Northeast Arcade' },
        { id: 'wp-se', x: 605, y: 325, label: 'East Walkway Junction' }
      ],
      edges: [
        ['main-gate', 'first-aid', 45],
        ['main-gate', 'wp-sw', 70],
        ['first-aid', 'restrooms', 65],
        ['first-aid', 'wp-sw', 48],
        ['restrooms', 'judging-room', 52],
        ['restrooms', 'food-court', 80],
        ['wp-sw', 'life-sci-hall', 38],
        ['wp-sw', 'judging-room', 68],
        ['wp-sw', 'wp-nw', 50],
        ['life-sci-hall', 'phys-sci-hall', 55],
        ['wp-nw', 'phys-sci-hall', 42],
        ['wp-nw', 'plenary-stage', 45],
        ['wp-nw', 'judging-room', 44],
        ['plenary-stage', 'wp-ne', 45],
        ['judging-room', 'wp-ne', 48],
        ['judging-room', 'wp-se', 55],
        ['wp-ne', 'robotics-arena', 42],
        ['robotics-arena', 'stem-pavilion', 58],
        ['wp-se', 'stem-pavilion', 52],
        ['wp-se', 'food-court', 50],
        ['wp-se', 'restrooms', 62]
      ]
    },
    city: {
      title: 'Kidapawan City Host & Transit Hub',
      subtitle: 'City Landmarks, Billeting, Dining & Transit',
      defaultFrom: 'overland-terminal',
      nodes: [
        {
          id: 'rstf-venue',
          name: '2026 RSTF Main Venue (City Gym)',
          shortName: 'RSTF Main Venue',
          category: 'stage',
          x: 455,
          y: 255,
          zone: 'Brgy. Poblacion',
          hours: '7:00 AM – 7:00 PM',
          description: 'Central fairgrounds hosting all 4 exhibit halls, plenary stage, and registration plaza.',
          accessibility: 'Dedicated tricycle & shuttle drop-off zone',
          googleMapsQuery: 'Kidapawan+City+Gymnasium+Cotabato'
        },
        {
          id: 'sdo-kidapawan',
          name: 'DepEd SDO Kidapawan City Office',
          shortName: 'SDO Kidapawan',
          category: 'service',
          x: 315,
          y: 165,
          zone: 'JP Laurel St.',
          hours: '7:30 AM – 5:30 PM',
          description: 'Host division command office, regional coaches briefing center, and backup secretariat.',
          accessibility: '5 min tricycle ride from main venue',
          googleMapsQuery: 'DepEd+Schools+Division+of+Kidapawan+City'
        },
        {
          id: 'city-plaza',
          name: 'Kidapawan City Plaza & Capitol Park',
          shortName: 'City Plaza',
          category: 'entrance',
          x: 455,
          y: 380,
          zone: 'Quezon Blvd.',
          hours: 'Open 24 Hours',
          description: 'Historic town square along Davao–Cotabato Highway; landmarks, ATMs, pharmacies, and evening food stalls.',
          accessibility: 'Paved walkways & pedestrian crossings',
          googleMapsQuery: 'Kidapawan+City+Plaza+Cotabato'
        },
        {
          id: 'overland-terminal',
          name: 'Kidapawan Overland Transport Terminal',
          shortName: 'Overland Terminal',
          category: 'entrance',
          x: 130,
          y: 415,
          zone: 'National Highway West',
          hours: 'Open 24 Hours',
          description: 'Regional bus & van hub for GenSan, Koronadal, Tacurong, Cotabato, and Davao arrivals; RSTF welcome booth inside.',
          accessibility: 'Official fair shuttle loop every 20 mins',
          googleMapsQuery: 'Kidapawan+City+Overland+Transport+Terminal'
        },
        {
          id: 'billeting-hub',
          name: 'Delegates Billeting & Hotel Quarter',
          shortName: 'Hotels & Billeting',
          category: 'exhibit',
          x: 240,
          y: 295,
          zone: 'National Highway',
          hours: '24/7 Check-in',
          description: 'Partner hotels, inns, and designated public-school billeting quarters for visiting Region XII delegations.',
          accessibility: 'Tricycle & shuttle pick-up points',
          googleMapsQuery: 'Hotels+near+Kidapawan+City+Plaza'
        },
        {
          id: 'dining-strip',
          name: 'Apo Sandawa Dining & Fruit Strip',
          shortName: 'Dining & Fruit Strip',
          category: 'food',
          x: 615,
          y: 390,
          zone: 'Quezon Blvd. East',
          hours: '7:00 AM – 10:00 PM',
          description: 'Local restaurants, coffee shops, Halal eateries, and fresh Kidapawan durian & rambutan stands.',
          accessibility: 'Street-level sidewalks',
          googleMapsQuery: 'Restaurants+Kidapawan+City+Quezon+Boulevard'
        },
        {
          id: 'city-hospital',
          name: 'Kidapawan Medical & Hospital Zone',
          shortName: 'Medical Center',
          category: 'service',
          x: 745,
          y: 265,
          zone: 'Sudapin Highway',
          hours: '24/7 Emergency',
          description: 'Nearest tertiary emergency hospital and urgent care center (~6 mins from the RSTF venue).',
          accessibility: '24/7 Ambulance & ER',
          googleMapsQuery: 'Kidapawan+Doctors+Hospital+Inc'
        },
        {
          id: 'mt-apo-gateway',
          name: 'Mt. Apo Eco-Tourism & Info Center',
          shortName: 'Mt. Apo Eco Center',
          category: 'exhibit',
          x: 690,
          y: 120,
          zone: 'Ilomavis / Foothills Road',
          hours: '8:00 AM – 5:00 PM',
          description: 'City tourism information desk showcasing Mt. Apo highland biodiversity and Kidapawan hot springs.',
          accessibility: 'Shuttle / tour van accessible',
          googleMapsQuery: 'Kidapawan+City+Tourism+Office'
        }
      ],
      waypoints: [
        { id: 'cwp-w', x: 320, y: 380, label: 'West Highway Junction' },
        { id: 'cwp-e', x: 600, y: 260, label: 'East Boulevard Crossing' }
      ],
      edges: [
        ['overland-terminal', 'billeting-hub', 850],
        ['overland-terminal', 'cwp-w', 950],
        ['billeting-hub', 'sdo-kidapawan', 700],
        ['billeting-hub', 'rstf-venue', 900],
        ['billeting-hub', 'cwp-w', 450],
        ['sdo-kidapawan', 'rstf-venue', 680],
        ['cwp-w', 'city-plaza', 550],
        ['city-plaza', 'rstf-venue', 480],
        ['city-plaza', 'dining-strip', 650],
        ['rstf-venue', 'cwp-e', 580],
        ['cwp-e', 'dining-strip', 520],
        ['cwp-e', 'city-hospital', 650],
        ['cwp-e', 'mt-apo-gateway', 900],
        ['sdo-kidapawan', 'mt-apo-gateway', 1500]
      ]
    }
  };

  // Intentionally left blank until Admin adds FAQ entries
  const FAQS = [];

  const KIDAPAWAN_SPOTS = [
    { id: 'spot-deped', name: 'DepEd SDO Kidapawan City', category: 'deped', lat: 7.0076, lng: 125.0898, address: 'JP Laurel St., Poblacion, Kidapawan City', description: 'Host Schools Division Office & command hub.' },
    { id: 'spot-kcnhs', name: 'Kidapawan City National High School (Host School)', category: 'deped', lat: 7.0083, lng: 125.0881, address: 'Roxas St., Poblacion, Kidapawan City', description: 'Official 2026 RSTF Host School (KCNHS).' },
    { id: 'spot-gym', name: 'Kidapawan City Gymnasium (Main Fairgrounds)', category: 'deped', lat: 7.0085, lng: 125.0910, address: 'City Hall Compound, Poblacion, Kidapawan City', description: 'Plenary Stage, Exhibit Halls A–D & Main Gate QR Check-In.' },
    { id: 'spot-hotel-1', name: "Eva's Hotel Kidapawan", category: 'hotel', lat: 7.0145, lng: 125.0910, address: 'National Highway, Brgy. Lanao, Kidapawan City', description: 'Central highway hotel near City Plaza.' },
    { id: 'spot-hotel-2', name: 'Apo Summit Hotel', category: 'hotel', lat: 7.0083, lng: 125.0894, address: 'Downtown Poblacion, Kidapawan City', description: 'Delegate & coach accommodation near Poblacion center.' },
    { id: 'spot-hotel-3', name: 'Boylyn Pensione Plaza', category: 'hotel', lat: 7.0099, lng: 125.0897, address: 'Brgy. Magsaysay / Calunasan Rd., Kidapawan City', description: 'Billeting-friendly rooms & dining.' },
    { id: 'spot-rest-1', name: 'Apo Sandawa Dining & Durian Strip', category: 'restaurant', lat: 7.0108, lng: 125.0913, address: 'Quezon Blvd. near City Plaza, Kidapawan City', description: 'Local grills, coffee shops & fresh durian stands.' },
    { id: 'spot-rest-2', name: "Penong's Barbecue Seafood & Grill", category: 'restaurant', lat: 7.0227, lng: 125.0880, address: 'National Highway, Brgy. Lanao, Kidapawan City', description: 'Popular family & delegation group dining.' },
    { id: 'spot-fast-1', name: 'Jollibee Kidapawan', category: 'fastfood', lat: 7.0136, lng: 125.0923, address: 'Quezon Blvd., Poblacion, Kidapawan City', description: 'Quick meals along Quezon Blvd. near downtown.' },
    { id: 'spot-fast-2', name: "McDonald's Kidapawan", category: 'fastfood', lat: 7.0125, lng: 125.0906, address: '348 Quezon Blvd., Poblacion, Kidapawan City', description: 'Drive-thru & dine-in along highway.' },
    { id: 'spot-fast-3', name: 'Chowking & Mang Inasal Plaza', category: 'fastfood', lat: 7.0109, lng: 125.0912, address: 'Quezon Blvd., Poblacion, Kidapawan City', description: 'Rice meals & noodles near City Plaza.' },
    { id: 'spot-hosp-1', name: 'Kidapawan Doctors Hospital Inc.', category: 'hospital', lat: 7.0088, lng: 125.0894, address: 'Quezon Blvd., Poblacion, Kidapawan City', description: '24/7 Emergency Room & tertiary care.' },
    { id: 'spot-hosp-2', name: 'Madonna General Hospital', category: 'hospital', lat: 7.0164, lng: 125.0916, address: 'Quezon Blvd., Kidapawan City', description: '24/7 urgent care & pharmacy.' },
    { id: 'spot-bank-1', name: 'LandBank Kidapawan Branch & ATM', category: 'bank', lat: 7.0110, lng: 125.0910, address: 'Quezon Blvd., Poblacion, Kidapawan City', description: 'Government banking & 24/7 ATM.' },
    { id: 'spot-bank-2', name: 'BDO Unibank & ATM Kidapawan', category: 'bank', lat: 7.0106, lng: 125.0911, address: 'Quezon Blvd. cor. Dayao St., Poblacion', description: 'ATM cash withdrawal & banking.' },
    { id: 'spot-bank-3', name: 'Metrobank & BPI ATM Hub', category: 'bank', lat: 7.0112, lng: 125.0914, address: 'Downtown Quezon Blvd., Poblacion', description: 'ATMs walking distance from City Gym.' },
    { id: 'spot-mall-1', name: 'Gaisano Grand Mall Kidapawan', category: 'mall', lat: 7.0240, lng: 125.0819, address: 'National Highway, Brgy. Lanao, Kidapawan City', description: 'Department store, supermarket, food court & ATMs.' },
    { id: 'spot-tour-1', name: 'Kidapawan City Plaza & Capitol Park', category: 'tourist', lat: 7.0106, lng: 125.0911, address: 'Quezon Blvd., Poblacion, Kidapawan City', description: 'Historic civic square & evening lights.' },
    { id: 'spot-tour-2', name: 'Lake Agco & Mt. Apo Natural Park Gateway', category: 'tourist', lat: 7.0174, lng: 125.2232, address: 'Ilomavis, Kidapawan City', description: 'Highland hot springs & Mt. Apo eco-tourism.' }
  ];

  const MAP_BUILDER_ASSETS = [
    { type: 'stage-hall', label: 'Plenary Stage / Gym', icon: '🏟️', w: 240, h: 125, color: '#f59e0b', category: 'stage' },
    { type: 'exhibit-hall', label: 'Exhibit Hall / Booths', icon: '🔬', w: 175, h: 120, color: '#7c5dfa', category: 'exhibit' },
    { type: 'school-bldg', label: 'School / Office Bldg', icon: '🏫', w: 165, h: 105, color: '#5b63f6', category: 'exhibit' },
    { type: 'service-cr', label: 'Secretariat / CR / Service', icon: '🛠️', w: 180, h: 110, color: '#38bdf8', category: 'service' },
    { type: 'food-hub', label: 'Food & Fruit Pavilion', icon: '🍽️', w: 185, h: 115, color: '#f97316', category: 'food' },
    { type: 'gate-reg', label: 'Main Gate / Check-In', icon: '🚪', w: 150, h: 85, color: '#10b981', category: 'entrance' },
    { type: 'clinic-hosp', label: 'First Aid / Hospital', icon: '🏥', w: 145, h: 95, color: '#ef4444', category: 'service' },
    { type: 'hotel-zone', label: 'Hotel / Billeting Zone', icon: '🏨', w: 155, h: 95, color: '#8b5cf6', category: 'exhibit' },
    { type: 'mall-zone', label: 'Mall / Commercial Hub', icon: '🏬', w: 165, h: 100, color: '#ec4899', category: 'food' },
    { type: 'park-trees', label: 'Plaza / Green Park', icon: '🌳', w: 160, h: 95, color: '#22c55e', category: 'entrance' },
    { type: 'parking-bay', label: 'Shuttle / Parking Bay', icon: '🚌', w: 155, h: 80, color: '#64748b', category: 'entrance' }
  ];

  const DEFAULT_CUSTOM_MAPS = {
    venue: {
      title: 'KIDAPAWAN CITY GYMNASIUM & CONVENTION GROUNDS',
      structures: [
        { id: 'str-plenary', type: 'stage-hall', label: 'Plenary Stage', icon: '🏟️', x: 330, y: 65, w: 240, h: 125, rot: 0, color: '#f59e0b' },
        { id: 'str-halla', type: 'exhibit-hall', label: 'Hall A · Life Sci', icon: '🔬', x: 75, y: 165, w: 175, h: 145, rot: 0, color: '#7c5dfa' },
        { id: 'str-hallb', type: 'exhibit-hall', label: 'Hall B · Phys Sci', icon: '⚡', x: 175, y: 58, w: 145, h: 110, rot: 0, color: '#7c5dfa' },
        { id: 'str-hallc', type: 'exhibit-hall', label: 'Hall C · Robotics', icon: '🤖', x: 580, y: 58, w: 155, h: 110, rot: 0, color: '#7c5dfa' },
        { id: 'str-halld', type: 'exhibit-hall', label: 'Hall D · STEM Expo', icon: '💡', x: 665, y: 185, w: 170, h: 145, rot: 0, color: '#7c5dfa' },
        { id: 'str-judging', type: 'service-cr', label: 'Judging & Secretariat', icon: '📋', x: 355, y: 235, w: 190, h: 115, rot: 0, color: '#38bdf8' },
        { id: 'str-food', type: 'food-hub', label: 'Culinary & Fruit Pavilion', icon: '🍽️', x: 605, y: 380, w: 190, h: 120, rot: 0, color: '#f97316' },
        { id: 'str-south', type: 'gate-reg', label: 'South Gate · First Aid · CR', icon: '🚪', x: 55, y: 395, w: 490, h: 115, rot: 0, color: '#10b981' }
      ],
      roads: [
        { id: 'rd-v1', x1: 130, y1: 395, x2: 750, y2: 395, width: 10, color: 'rgba(148,163,255,0.22)' },
        { id: 'rd-v2', x1: 350, y1: 195, x2: 350, y2: 395, width: 10, color: 'rgba(148,163,255,0.22)' },
        { id: 'rd-v3', x1: 560, y1: 195, x2: 560, y2: 395, width: 10, color: 'rgba(148,163,255,0.22)' }
      ],
      labels: [],
      nodes: JSON.parse(JSON.stringify(MAP_DATA.venue.nodes)),
      waypoints: JSON.parse(JSON.stringify(MAP_DATA.venue.waypoints)),
      edges: JSON.parse(JSON.stringify(MAP_DATA.venue.edges))
    },
    city: {
      title: 'KIDAPAWAN CITY HOST & TRANSIT HUB',
      structures: [
        { id: 'str-c-gym', type: 'stage-hall', label: 'RSTF Main Venue (Gym)', icon: '🏟️', x: 380, y: 205, w: 150, h: 95, rot: 0, color: '#f59e0b' },
        { id: 'str-c-sdo', type: 'school-bldg', label: 'DepEd SDO Kidapawan', icon: '🏫', x: 240, y: 120, w: 150, h: 85, rot: 0, color: '#38bdf8' },
        { id: 'str-c-plaza', type: 'park-trees', label: 'Kidapawan City Plaza', icon: '🌳', x: 380, y: 335, w: 150, h: 90, rot: 0, color: '#10b981' },
        { id: 'str-c-term', type: 'parking-bay', label: 'Overland Terminal', icon: '🚌', x: 60, y: 375, w: 145, h: 80, rot: 0, color: '#64748b' },
        { id: 'str-c-hotel', type: 'hotel-zone', label: 'Billeting & Hotels', icon: '🏨', x: 165, y: 250, w: 150, h: 85, rot: 0, color: '#8b5cf6' },
        { id: 'str-c-dine', type: 'food-hub', label: 'Quezon Blvd Dining', icon: '🍽️', x: 540, y: 345, w: 150, h: 85, rot: 0, color: '#f97316' },
        { id: 'str-c-hosp', type: 'clinic-hosp', label: 'Medical & Hospital Zone', icon: '🏥', x: 670, y: 215, w: 150, h: 90, rot: 0, color: '#ef4444' },
        { id: 'str-c-eco', type: 'park-trees', label: 'Mt. Apo Eco Gateway', icon: '⛰️', x: 615, y: 75, w: 155, h: 85, rot: 0, color: '#22c55e' }
      ],
      roads: [
        { id: 'rd-c1', x1: 40, y1: 415, x2: 860, y2: 365, width: 14, color: 'rgba(245,158,11,0.28)' },
        { id: 'rd-c2', x1: 210, y1: 500, x2: 320, y2: 155, width: 10, color: 'rgba(148,163,255,0.22)' },
        { id: 'rd-c3', x1: 320, y1: 155, x2: 760, y2: 105, width: 10, color: 'rgba(148,163,255,0.22)' },
        { id: 'rd-c4', x1: 455, y1: 80, x2: 455, y2: 480, width: 8, color: 'rgba(148,163,255,0.18)' }
      ],
      labels: [],
      nodes: JSON.parse(JSON.stringify(MAP_DATA.city.nodes)),
      waypoints: JSON.parse(JSON.stringify(MAP_DATA.city.waypoints)),
      edges: JSON.parse(JSON.stringify(MAP_DATA.city.edges))
    }
  };

  const MASCOT_STICKERS = [
    { id: 'Myna_Waving_Hand', label: 'Hi!', src: './mascot/Myna_Waving_Hand.webp' },
    { id: 'Myna_Happy', label: 'Yay!', src: './mascot/Myna_Happy.webp' },
    { id: 'Myna_winner', label: 'Winner!', src: './mascot/Myna_winner.webp' },
    { id: 'Myna_Chat', label: 'Let’s Chat', src: './mascot/Myna_Chat.webp' },
    { id: 'Myna_Help', label: 'Help!', src: './mascot/Myna_Help.webp' },
    { id: 'Myna_Sad', label: 'Aww', src: './mascot/Myna_Sad.webp' },
    { id: 'Myna_Shopping', label: 'Merch!', src: './mascot/Myna_Shopping.webp' },
    { id: 'Myna_Main_Page', label: 'Ready!', src: './mascot/Myna_Main_Page.webp' },
    { id: 'Myna_and_Friend_Building', label: 'Building', src: './mascot/Myna_and_Friend_Building.webp' },
    { id: 'Myna_playing_with_friend', label: 'Fun!', src: './mascot/Myna_playing_with_friend.webp' }
  ];

  const CHAT_REACTIONS = [
    { key: 'like', emoji: '👍', label: 'Like' },
    { key: 'love', emoji: '❤️', label: 'Love' },
    { key: 'wow', emoji: '😮', label: 'Wow' },
    { key: 'haha', emoji: '😂', label: 'Haha' },
    { key: 'clap', emoji: '👏', label: 'Clap' },
    { key: 'sad', emoji: '😢', label: 'Sad' }
  ];

  const MERCH_ITEMS = [];

  const SECRET_QUESTIONS = [
    'What is the name of your current or alma mater school?',
    'What is your favorite science branch or element?',
    'What city or municipality were you born in?',
    'What is the name of your first teacher or mentor?'
  ];

  const EMERGENCY_CONTACTS = [];

  const CHANNELS = [
    {
      id: 'general',
      name: 'General Lobby',
      short: 'General',
      topic: 'Open attendee chat, welcomes & fair updates',
      readOnly: false
    },
    {
      id: 'help',
      name: 'Wayfinding & Help',
      short: 'Help',
      topic: 'Ask @Myna or marshals for directions & logistics',
      readOnly: false
    },
    {
      id: 'exhibits',
      name: 'Exhibits & Q&A',
      short: 'Exhibits',
      topic: 'Discuss STEM projects, booths & robotics demos',
      readOnly: false
    },
    {
      id: 'announcements',
      name: 'Official Notices',
      short: 'Notices',
      topic: 'Verified updates from the 2026 RSTF Secretariat',
      readOnly: true
    }
  ];

  const SEED_MESSAGES = {
    general: [],
    help: [],
    exhibits: [],
    announcements: []
  };

  const GALLERY = [];

  const EXHIBIT_CATEGORY_CODES = [
    { code: 'LS-I', fullName: 'Life Science – Individual', participation: '1 student researcher', category: 'Life Science', venueId: 'life-sci-hall' },
    { code: 'LS-T', fullName: 'Life Science – Team', participation: '2–3 student researchers', category: 'Life Science', venueId: 'life-sci-hall' },
    { code: 'PS-I', fullName: 'Physical Science – Individual', participation: '1 student researcher', category: 'Physical Science', venueId: 'phys-sci-hall' },
    { code: 'PS-T', fullName: 'Physical Science – Team', participation: '2–3 student researchers', category: 'Physical Science', venueId: 'phys-sci-hall' },
    { code: 'RIM-I', fullName: 'Robotics and Intelligent Machines – Individual', participation: '1 student researcher', category: 'Robotics and Intelligent Machines', venueId: 'robotics-arena' },
    { code: 'RIM-T', fullName: 'Robotics and Intelligent Machines – Team', participation: '2–3 student researchers', category: 'Robotics and Intelligent Machines', venueId: 'robotics-arena' },
    { code: 'MCS-I', fullName: 'Mathematics and Computational Science – Individual', participation: '1 student researcher', category: 'Mathematics and Computational Science', venueId: 'stem-pavilion' },
    { code: 'MCS-T', fullName: 'Mathematics and Computational Science – Team', participation: '2–3 student researchers', category: 'Mathematics and Computational Science', venueId: 'stem-pavilion' },
    { code: 'SIE-I', fullName: 'Science Innovation Expo – Individual', participation: '1 student researcher', category: 'Science Innovation Expo', venueId: 'stem-pavilion' },
    { code: 'SIE-T', fullName: 'Science Innovation Expo – Team', participation: '2–3 student researchers', category: 'Science Innovation Expo', venueId: 'stem-pavilion' }
  ];

  global.RSTF_DATA = {
    DEFAULT_SETTINGS,
    EVENT_META,
    SCHEDULE,
    EXHIBITS,
    EXHIBIT_CATEGORY_CODES,
    UNIT_LOGOS,
    DIVISIONS,
    MAP_DATA,
    MAP_BUILDER_ASSETS,
    DEFAULT_CUSTOM_MAPS,
    KIDAPAWAN_SPOTS,
    FAQS,
    EMERGENCY_CONTACTS,
    GALLERY,
    CHANNELS,
    MASCOT_STICKERS,
    CHAT_REACTIONS,
    MERCH_ITEMS,
    SECRET_QUESTIONS,
    SEED_MESSAGES
  };
})(window);
