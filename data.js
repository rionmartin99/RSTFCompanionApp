/*
 * ============================================================================
 * CHANGE LOG (Max 5 entries — newest on top, oldest removed when > 5)
 * v2.2.0 | December 3, 2026, 09:15 AM | [New Feature / Fix] Removed Sugni from malls, updated verified Kidapawan City GPS coordinates, centered default SVG venue pin coordinates, and added MAP_BUILDER_ASSETS and DEFAULT_CUSTOM_MAPS blueprints for the Admin Map Builder.
 * v2.0.0 | December 3, 2026, 08:13 AM | [New Feature] Added UNIT_LOGOS (official & school logos), KIDAPAWAN_SPOTS (18 categorized city spots), CHAT_HASHTAGS, CHAT_REACTIONS (Facebook-style), MERCH_ITEMS, SECRET_QUESTIONS, venueCheckinCode & GCash defaults; emptied FAQS until Admin populates.
 * v1.1.0 | December 3, 2026, 06:16 AM | [New Feature] Removed live broadcast flags, added Google Apps Script API config (RSTF_CONFIG), Master Switch defaults (DEFAULT_SETTINGS), and Drive-backed Photo Gallery defaults (GALLERY).
 * v1.0.0 | December 3, 2026, 06:00 AM | [New Feature] Initial structured dataset for 2026 RSTF SOCCSKSARGEN (events, exhibits, divisions, venue/city maps, FAQs, emergency contacts, and public chat channels/messages).
 * ============================================================================
 */
(function (global) {
  'use strict';

  // Paste your deployed Google Apps Script Web App URL in apiUrl to connect Drive & Sheets across all devices.
  global.RSTF_CONFIG = global.RSTF_CONFIG || {
    apiUrl: '',
    pollIntervalMs: 15000
  };

  const DEFAULT_SETTINGS = {
    appActive: true,
    maintenanceTitle: '2026 RSTF App Temporarily Paused',
    maintenanceMessage: 'The 2026 Regional Science & Technology Fair companion portal is undergoing scheduled updates by the Kidapawan Secretariat. Please check back shortly.',
    chatEnabled: true,
    chatBotEnabled: true,
    announcementsBanner: 'Welcome to Kidapawan City! Scan the Venue QR upon arrival at the Main Gate.',
    venueCheckinCode: 'RSTF2026-KIDAPAWAN-CHECKIN',
    gcashName: '2026 RSTF Kidapawan Secretariat',
    gcashNumber: '0917-555-2026',
    gcashQrUrl: '',
    logoUrl: './LOGO%20(WITH%20SEALS).png',
    bannerUrl: './Tarpaulin.png'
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

  const SCHEDULE = [
    {
      id: 'sched-01',
      day: 'day1',
      dateLabel: 'Dec 12',
      time: '07:30 AM',
      endTime: '09:00 AM',
      title: 'Delegates Arrival, Registration & Booth Ingress',
      category: 'ceremony',
      color: 'blue',
      venueId: 'main-gate',
      venueName: 'Main Gate & Registration Desk',
      description: 'QR pass verification, division kit distribution, and final safety inspection for exhibit booths across Halls A–D.'
    },
    {
      id: 'sched-02',
      day: 'day1',
      dateLabel: 'Dec 12',
      time: '09:00 AM',
      endTime: '10:30 AM',
      title: 'Grand Opening Program & Keynote Address',
      category: 'ceremony',
      color: 'amber',
      venueId: 'plenary-stage',
      venueName: 'Main Plenary Stage & Gymnasium',
      description: 'Parade of the 8 SOCCSKSARGEN Divisions, cultural welcome showcase, and regional keynote on resilient STEM innovation.'
    },
    {
      id: 'sched-03',
      day: 'day1',
      dateLabel: 'Dec 12',
      time: '10:45 AM',
      endTime: '12:00 PM',
      title: 'Ribbon Cutting & Public Viewing of Exhibits',
      category: 'exhibits',
      color: 'teal',
      venueId: 'life-sci-hall',
      venueName: 'Halls A–D Exhibit Pavilions',
      description: 'Official opening of Life Science, Physical Science, Robotics, and STEM Innovation Expo galleries to visitors and students.'
    },
    {
      id: 'sched-04',
      day: 'day1',
      dateLabel: 'Dec 12',
      time: '01:00 PM',
      endTime: '03:30 PM',
      title: 'Scientific Review & Oral Defense — Round 1',
      category: 'judging',
      color: 'purple',
      venueId: 'judging-room',
      venueName: 'Judging & Secretariat Hub',
      description: 'Panel evaluation for Life Science and Physical Science (Individual & Team) finalists with research paper defense.'
    },
    {
      id: 'sched-05',
      day: 'day1',
      dateLabel: 'Dec 12',
      time: '02:00 PM',
      endTime: '04:30 PM',
      title: 'Robotics & Intelligent Machines Live Demo',
      category: 'exhibits',
      color: 'blue',
      venueId: 'robotics-arena',
      venueName: 'Hall C: Robotics Arena',
      description: 'Autonomous sensor trials, AI hazard-detection demos, and real-time hardware troubleshooting showcase.'
    },
    {
      id: 'sched-06',
      day: 'day1',
      dateLabel: 'Dec 12',
      time: '04:30 PM',
      endTime: '06:00 PM',
      title: 'Young Scientists Fellowship & Cultural Night',
      category: 'congress',
      color: 'emerald',
      venueId: 'food-court',
      venueName: 'Kidapawan Culinary & Cultural Courtyard',
      description: 'SOCCSKSARGEN cultural exchange, Kidapawan tropical fruit showcase, and mentor-delegate networking mixer.'
    },
    {
      id: 'sched-07',
      day: 'day2',
      dateLabel: 'Dec 13',
      time: '08:00 AM',
      endTime: '10:30 AM',
      title: 'Robotics & STEM Innovation Expo Judging',
      category: 'judging',
      color: 'purple',
      venueId: 'robotics-arena',
      venueName: 'Halls C & D: Robotics & STEM Pavilions',
      description: 'Final technical rubric scoring for Robotics, Math & Computational Science, and community-ready STEM prototypes.'
    },
    {
      id: 'sched-08',
      day: 'day2',
      dateLabel: 'Dec 13',
      time: '10:30 AM',
      endTime: '12:00 PM',
      title: 'Regional STEM Congress & AI Literacy Forum',
      category: 'congress',
      color: 'teal',
      venueId: 'plenary-stage',
      venueName: 'Main Plenary Stage & Gymnasium',
      description: 'Interactive seminar for student researchers and coaches on ethical AI tools, patent filing, and NSTF readiness.'
    },
    {
      id: 'sched-09',
      day: 'day2',
      dateLabel: 'Dec 13',
      time: '01:00 PM',
      endTime: '02:30 PM',
      title: 'People’s Choice Voting & Community STEM Tour',
      category: 'exhibits',
      color: 'blue',
      venueId: 'stem-pavilion',
      venueName: 'Hall D: Math & STEM Innovation Expo',
      description: 'Open-floor interaction where visiting schools and guests vote for the 2026 SOCCSKSARGEN People’s Choice Exhibit.'
    },
    {
      id: 'sched-10',
      day: 'day2',
      dateLabel: 'Dec 13',
      time: '02:30 PM',
      endTime: '03:30 PM',
      title: 'Judges Deliberation & NSTF Qualifier Validation',
      category: 'judging',
      color: 'purple',
      venueId: 'judging-room',
      venueName: 'Judging & Secretariat Hub',
      description: 'Tabulation audit and verification of regional champions advancing to the 2027 National Science & Technology Fair.'
    },
    {
      id: 'sched-11',
      day: 'day2',
      dateLabel: 'Dec 13',
      time: '03:30 PM',
      endTime: '05:00 PM',
      title: 'Grand Awarding & Closing Ceremonies',
      category: 'awards',
      color: 'amber',
      venueId: 'plenary-stage',
      venueName: 'Main Plenary Stage & Gymnasium',
      description: 'Presentation of Best Research Posters, Best Oral Presenters, Regional Champions, and handover of the RSTF banner.'
    },
    {
      id: 'sched-12',
      day: 'day2',
      dateLabel: 'Dec 13',
      time: '05:00 PM',
      endTime: '06:00 PM',
      title: 'Booth Egress & Safe Departure Dispatch',
      category: 'ceremony',
      color: 'emerald',
      venueId: 'main-gate',
      venueName: 'Main Gate & Transport Staging',
      description: 'Equipment clearance, certificate pickup, and shuttle coordination toward Kidapawan Overland Terminal and hotels.'
    }
  ];

  const EXHIBITS = [
    {
      id: 'ex-01',
      title: 'ApoBot: Autonomous Slope & Landslide Sentinel',
      category: 'Robotics & Intelligent Machines',
      division: 'Kidapawan City',
      booth: 'C-01',
      venueId: 'robotics-arena',
      team: 'Kidapawan City NHS Robotics Guild',
      summary: 'Solar-assisted quadruped sensor node monitoring soil moisture, vibration, and rainfall thresholds along Mt. Apo barangay roads with LoRaWAN alerts.',
      motif: 'robotics',
      gradient: 'linear-gradient(145deg, #43187a 0%, #6d28d9 48%, #0ea5e9 100%)'
    },
    {
      id: 'ex-02',
      title: 'DurioShield: Durian Husk Bio-Polymer Packaging',
      category: 'Life Science',
      division: 'Cotabato',
      booth: 'A-04',
      venueId: 'life-sci-hall',
      team: 'Cotabato Provincial Science HS',
      summary: 'Cellulose-extracted biodegradable food films derived from Kidapawan & Cotabato durian husks with natural antifungal properties.',
      motif: 'eco',
      gradient: 'linear-gradient(145deg, #065f46 0%, #14b8a6 55%, #f59e0b 100%)'
    },
    {
      id: 'ex-03',
      title: 'SolarHydro Micro-Turbine for Upland Streams',
      category: 'Physical Science',
      division: 'South Cotabato',
      booth: 'B-02',
      venueId: 'phys-sci-hall',
      team: 'Koronadal-South Cotabato STEM Lab',
      summary: 'Hybrid pico-hydro and perovskite-enhanced photovoltaic generator engineered for off-grid indigenous learning centers.',
      motif: 'energy',
      gradient: 'linear-gradient(145deg, #0f3d7a 0%, #2563eb 52%, #f59e0b 100%)'
    },
    {
      id: 'ex-04',
      title: 'T’nalak GraphNet: Flood Evacuation Optimizer',
      category: 'Math & Computational Science',
      division: 'Koronadal City',
      booth: 'D-03',
      venueId: 'stem-pavilion',
      team: 'KNCHS Applied Math Circle',
      summary: 'Dynamic shortest-path network algorithm computing resilient evacuation routes across flood-prone Koronadal and Marbel tributaries.',
      motif: 'math',
      gradient: 'linear-gradient(145deg, #1e1b4b 0%, #4f46e5 55%, #ec4899 100%)'
    },
    {
      id: 'ex-05',
      title: 'Sarangani ReefGuard AI Acoustic Classifier',
      category: 'STEM Innovation Expo',
      division: 'Sarangani',
      booth: 'D-07',
      venueId: 'stem-pavilion',
      team: 'Alabel National Science HS',
      summary: 'Edge-AI hydrophone buoy classifying blast-fishing signatures and coral reef biodiversity index in Sarangani Bay.',
      motif: 'trophy',
      gradient: 'linear-gradient(145deg, #0e7490 0%, #06b6d4 52%, #facc15 100%)'
    },
    {
      id: 'ex-06',
      title: 'TunaScale Bio-Ceramic Bone Graft Composite',
      category: 'Life Science',
      division: 'General Santos City',
      booth: 'A-09',
      venueId: 'life-sci-hall',
      team: 'GenSan City Science Innovators',
      summary: 'Hydroxyapatite synthesized from GenSan yellowfin tuna processing waste for sustainable biomedical tissue engineering.',
      motif: 'medtech',
      gradient: 'linear-gradient(145deg, #3b0764 0%, #9333ea 55%, #38bdf8 100%)'
    },
    {
      id: 'ex-07',
      title: 'Liguasan Marsh Phytoremediation Charcoal',
      category: 'Physical Science',
      division: 'Sultan Kudarat',
      booth: 'B-08',
      venueId: 'phys-sci-hall',
      team: 'Isulan Research Collective',
      summary: 'Activated water-hyacinth biochar filter capable of adsorbing heavy metals and agricultural runoff in rural water systems.',
      motif: 'physics',
      gradient: 'linear-gradient(145deg, #115e59 0%, #0d9488 50%, #3b82f6 100%)'
    },
    {
      id: 'ex-08',
      title: 'AgriSense Rice-Pest Vision Drone',
      category: 'Robotics & Intelligent Machines',
      division: 'Tacurong City',
      booth: 'C-06',
      venueId: 'robotics-arena',
      team: 'Tacurong City STEM Flyers',
      summary: 'Lightweight hexacopter running offline computer vision to detect rice tungro and stemborer hotspots across smallholder farms.',
      motif: 'agri',
      gradient: 'linear-gradient(145deg, #7c2d12 0%, #ea580c 52%, #10b981 100%)'
    }
  ];

  const UNIT_LOGOS = [
    { id: 'unit-off-1', name: 'Bagong Pilipinas', unitType: 'official', zone: 'National Emblem', projects: 0, delegates: 0, badge: 'PH', color: '#2563eb', logoUrl: '' },
    { id: 'unit-off-2', name: 'Department of Education', unitType: 'official', zone: 'DepEd National', projects: 0, delegates: 0, badge: 'DEPED', color: '#dc2626', logoUrl: '' },
    { id: 'unit-off-3', name: 'DepEd SOCCSKSARGEN', unitType: 'official', zone: 'Region XII', projects: 0, delegates: 0, badge: 'REG12', color: '#7c3aed', logoUrl: '' },
    { id: 'unit-off-4', name: 'DepEd Kidapawan City', unitType: 'official', zone: '2026 Host Division', projects: 18, delegates: 64, badge: 'HOST', color: '#f59e0b', logoUrl: '' },
    { id: 'unit-div-2', name: 'General Santos City', unitType: 'division', zone: 'Zone B · South Wing', projects: 16, delegates: 58, badge: 'GSC', color: '#38bdf8', logoUrl: '' },
    { id: 'unit-div-3', name: 'Koronadal City', unitType: 'division', zone: 'Zone C · Central Hall', projects: 15, delegates: 52, badge: 'KOR', color: '#a855f7', logoUrl: '' },
    { id: 'unit-div-4', name: 'South Cotabato', unitType: 'division', zone: 'Zone B · East Wing', projects: 16, delegates: 56, badge: 'SOC', color: '#10b981', logoUrl: '' },
    { id: 'unit-div-5', name: 'Cotabato', unitType: 'division', zone: 'Zone A · North Wing', projects: 17, delegates: 60, badge: 'COT', color: '#f97316', logoUrl: '' },
    { id: 'unit-div-6', name: 'Sultan Kudarat', unitType: 'division', zone: 'Zone C · West Wing', projects: 14, delegates: 48, badge: 'SKD', color: '#14b8a6', logoUrl: '' },
    { id: 'unit-div-7', name: 'Tacurong City', unitType: 'division', zone: 'Zone D · Tech Bay', projects: 13, delegates: 44, badge: 'TAC', color: '#6366f1', logoUrl: '' },
    { id: 'unit-div-8', name: 'Sarangani', unitType: 'division', zone: 'Zone D · Eco Bay', projects: 14, delegates: 50, badge: 'SAR', color: '#ec4899', logoUrl: '' }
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
      nodes: JSON.parse(JSON.stringify(MAP_DATA.city.nodes)),
      waypoints: JSON.parse(JSON.stringify(MAP_DATA.city.waypoints)),
      edges: JSON.parse(JSON.stringify(MAP_DATA.city.edges))
    }
  };

  const CHAT_HASHTAGS = [
    '#Announcement',
    '#Schedule',
    '#Wayfinding',
    '#Exhibits',
    '#Attendance',
    '#Merch',
    '#Help',
    '#Question'
  ];

  const CHAT_REACTIONS = [
    { key: 'like', emoji: '👍', label: 'Like' },
    { key: 'love', emoji: '❤️', label: 'Love' },
    { key: 'wow', emoji: '😮', label: 'Wow' },
    { key: 'haha', emoji: '😂', label: 'Haha' },
    { key: 'clap', emoji: '👏', label: 'Clap' },
    { key: 'sad', emoji: '😢', label: 'Sad' }
  ];

  const MERCH_ITEMS = [
    {
      id: 'merch-01',
      name: '2026 RSTF SOCCSKSARGEN Official Lanyard',
      description: 'Woven lanyard featuring the Kidapawan City & Region XII emblem and detachable badge clip.',
      price: 120,
      stock: 150,
      category: 'Accessories',
      sizes: 'Standard',
      imageUrl: './LOGO%20(WITH%20SEALS).png',
      available: true
    },
    {
      id: 'merch-02',
      name: '2026 RSTF Commemorative STEM Shirt',
      description: 'Breathable cotton-blend shirt with full-color 2026 RSTF SOCCSKSARGEN crest.',
      price: 450,
      stock: 80,
      category: 'Apparel',
      sizes: 'XS,S,M,L,XL,2XL',
      imageUrl: './Tarpaulin.png',
      available: true
    }
  ];

  const SECRET_QUESTIONS = [
    'What is the name of your current or alma mater school?',
    'What is your favorite science branch or element?',
    'What city or municipality were you born in?',
    'What is the name of your first teacher or mentor?'
  ];

  const EMERGENCY_CONTACTS = [
    {
      title: 'Venue Medical & First Aid Desk',
      number: 'Local Ext. 101 · +63 917 555 0126',
      location: 'South Concourse (beside Main Gate)',
      venueId: 'first-aid',
      note: 'CDRRMO standby medics & ambulance on site'
    },
    {
      title: 'RSTF Event Secretariat & Lost/Found',
      number: '+63 64 555 2026',
      location: 'Judging & Secretariat Conference Hub',
      venueId: 'judging-room',
      note: 'Schedule concerns, ID replacement, lost items'
    },
    {
      title: 'Kidapawan City CDRRMO & Police Desk',
      number: '911 / +63 64 577 1234',
      location: 'City Plaza & Main Gate Security Post',
      venueId: 'main-gate',
      note: '24/7 emergency response & traffic assistance'
    }
  ];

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
      topic: 'Ask @RSTF Bot or marshals for directions & logistics',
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
    general: [
      {
        id: 'msg-g1',
        author: 'RSTF Info Bot',
        role: 'AI Concierge',
        division: 'Kidapawan City',
        avatarColor: '#5b63f6',
        isBot: true,
        timestamp: '08:15 AM',
        text: 'Maayong aga, Region XII! Welcome to the 2026 Regional Science & Technology Fair here in Kidapawan City. Ask anything about schedules, booths, or directions anytime!',
        actions: [
          { label: 'Explore Venue Map', action: 'nav', target: 'maps' },
          { label: 'View Day 1 Schedule', action: 'nav', target: 'events' }
        ],
        reactions: { '👍': 14, '🎉': 9 }
      },
      {
        id: 'msg-g2',
        author: 'Engr. Marco Villanueva',
        role: 'Coach',
        division: 'General Santos City',
        avatarColor: '#38bdf8',
        isBot: false,
        timestamp: '08:32 AM',
        text: 'Just arrived at the Main Gate with the GenSan Life Science team! Registration was super smooth and the tarpaulin arch looks awesome.',
        reactions: { '👍': 7, '❤️': 5 }
      },
      {
        id: 'msg-g3',
        author: 'Clarisse Dizon',
        role: 'Student Presenter',
        division: 'Kidapawan City',
        avatarColor: '#f59e0b',
        isBot: false,
        timestamp: '08:45 AM',
        text: 'Welcome to Kidapawan! Drop by Booth C-01 in Hall C later if you want to see our ApoBot slope sentinel demo.',
        replyTo: { author: 'Engr. Marco Villanueva', snippet: 'Just arrived at the Main Gate with the GenSan Life Science team!' },
        reactions: { '🎉': 6, '❤️': 4 }
      }
    ],
    help: [
      {
        id: 'msg-h1',
        author: 'RSTF Info Bot',
        role: 'Wayfinder Bot',
        division: 'Secretariat',
        avatarColor: '#14b8a6',
        isBot: true,
        timestamp: '08:10 AM',
        text: 'Need directions inside the Kidapawan City Gymnasium & Grounds? Type where you want to go (e.g., "Robotics Arena", "Food Court", "First Aid", or "Wi-Fi") and I will map it for you!',
        actions: [
          { label: 'Locate Hall C · Robotics', action: 'locate', target: 'robotics-arena' },
          { label: 'Locate Food & Fruit Hub', action: 'locate', target: 'food-court' }
        ],
        reactions: { '👍': 11 }
      },
      {
        id: 'msg-h2',
        author: 'Ma’am Teresa Alonzo',
        role: 'Marshal',
        division: 'SDO Kidapawan',
        avatarColor: '#a855f7',
        isBot: false,
        timestamp: '08:40 AM',
        text: 'Reminder for coaches: Drinking water refill tanks and the 40-port phone charging bar are right beside the Comfort Rooms in the South Central Arcade.',
        reactions: { '👍': 8 }
      }
    ],
    exhibits: [
      {
        id: 'msg-e1',
        author: 'Jomar Talib',
        role: 'Student Presenter',
        division: 'Cotabato',
        avatarColor: '#10b981',
        isBot: false,
        timestamp: '08:25 AM',
        text: 'Booth A-04 (DurioShield biodegradable durian-husk packaging) is ready for visitors! Come check out our tensile strength samples.',
        reactions: { '🎉': 8, '👍': 6 }
      },
      {
        id: 'msg-e2',
        author: 'Hannah Reyes',
        role: 'Visitor',
        division: 'Koronadal City',
        avatarColor: '#ec4899',
        isBot: false,
        timestamp: '08:50 AM',
        text: 'Excited for the Robotics & Intelligent Machines Live Demo at 2:00 PM today! Which hall is hosting the drone cage?',
        reactions: { '👍': 3 }
      },
      {
        id: 'msg-e3',
        author: 'RSTF Info Bot',
        role: 'AI Concierge',
        division: 'Secretariat',
        avatarColor: '#5b63f6',
        isBot: true,
        timestamp: '08:51 AM',
        text: 'The autonomous drone cage and live testing mat are inside Hall C: Robotics & Intelligent Machines (Northeast Wing), starting at 2:00 PM today!',
        actions: [
          { label: 'Pin Hall C on Map', action: 'locate', target: 'robotics-arena' }
        ],
        reactions: { '👍': 5 }
      }
    ],
    announcements: [
      {
        id: 'msg-a1',
        author: '2026 RSTF Secretariat',
        role: 'Official Host',
        division: 'DepEd Region XII',
        avatarColor: '#f97316',
        isBot: false,
        timestamp: '07:45 AM',
        text: '[PINNED] Opening Program begins promptly at 9:00 AM inside the Main Plenary Stage & Gymnasium. All division banner bearers please assemble at the South Entrance by 8:40 AM.',
        actions: [
          { label: 'Route to Plenary Stage', action: 'locate', target: 'plenary-stage' }
        ],
        reactions: { '👍': 24, '🎉': 12 }
      },
      {
        id: 'msg-a2',
        author: 'Kidapawan Host Committee',
        role: 'Official Host',
        division: 'SDO Kidapawan City',
        avatarColor: '#5b63f6',
        isBot: false,
        timestamp: '08:20 AM',
        text: '[TRANSIT ADVISORY] Official RSTF shuttle vans loop every 20 minutes between Kidapawan Overland Terminal, City Plaza, and the Main Gate until 6:30 PM.',
        actions: [
          { label: 'View City Transit Map', action: 'citymap', target: 'overland-terminal' }
        ],
        reactions: { '👍': 18 }
      }
    ]
  };

  const GALLERY = [
    {
      id: 'gal-01',
      title: 'Official 2026 RSTF SOCCSKSARGEN Tarpaulin Banner',
      caption: 'Kidapawan City Host Artwork — December 12–13, 2026',
      category: 'brand',
      imageUrl: './Tarpaulin.png',
      uploadedBy: 'SDO Kidapawan Secretariat',
      uploadedAt: 'Dec 12, 2026'
    },
    {
      id: 'gal-02',
      title: '2026 RSTF Official Seal & Partner Emblems',
      caption: 'Bagong Pilipinas, DepEd, DepEd Region XII, and SDO Kidapawan City',
      category: 'brand',
      imageUrl: './LOGO%20(WITH%20SEALS).png',
      uploadedBy: 'SDO Kidapawan Secretariat',
      uploadedAt: 'Dec 12, 2026'
    }
  ];

  global.RSTF_DATA = {
    DEFAULT_SETTINGS,
    EVENT_META,
    SCHEDULE,
    EXHIBITS,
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
    CHAT_HASHTAGS,
    CHAT_REACTIONS,
    MERCH_ITEMS,
    SECRET_QUESTIONS,
    SEED_MESSAGES
  };
})(window);
