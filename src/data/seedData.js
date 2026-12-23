// Realistic fictional dataset for Datastraw Technologies — RosterFlow
// - 4 operational pods + 4 pod leads
// - 32 employees (DS-101 to DS-132)
// - 15 brands: 12 single-resource (80%) + 3 multi-resource (20%)
// - Diverse operational rules: 365-day CS, Mon-Sat ACC/NDR, Mon-Fri Retention, Sunday/holiday overrides
// - Rotating & staggered weekly offs, shared multi-brand specialists, realistic leaves & conflicts

const ALL_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MON_SAT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON_FRI = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

export function createSeedData() {
  const pods = [
    {
      id: 'pod-alpha',
      code: 'POD-A',
      name: 'Pod Alpha — Luxe & Beauty',
      description: 'Premium skincare, haircare, and fragrance D2C brands with high-touch CX SLAs.',
      color: '#4f46e5',
      lead_employee_id: 'DS-101',
      is_active: true,
    },
    {
      id: 'pod-beta',
      code: 'POD-B',
      name: 'Pod Beta — Apparel & Lifestyle',
      description: 'Fast-moving fashion, denim, ethnic wear, and footwear brands with peak NDR volumes.',
      color: '#0284c7',
      lead_employee_id: 'DS-102',
      is_active: true,
    },
    {
      id: 'pod-gamma',
      code: 'POD-C',
      name: 'Pod Gamma — Health & Wellness',
      description: 'Nutrition, sleep, hydration, and ayurvedic subscription brands requiring strong retention.',
      color: '#059669',
      lead_employee_id: 'DS-103',
      is_active: true,
    },
    {
      id: 'pod-delta',
      code: 'POD-D',
      name: 'Pod Delta — Home & Electronics',
      description: 'Consumer audio, kitchenware, and home decor brands with technical warranty workflows.',
      color: '#d97706',
      lead_employee_id: 'DS-104',
      is_active: true,
    },
  ];

  const employees = [
    // Pod Leads (4)
    { id: 'DS-101', employee_code: 'DS-101', full_name: 'Meera Nair', email: 'meera.nair@datastraw.example', phone: '+91 98201 10101', designation: 'Pod Lead', pod_id: 'pod-alpha', is_pod_lead: true, employment_status: 'active', preferred_weekly_off: 'Sunday', skills: ['CS', 'ACC', 'NDR', 'RET'], max_brands_per_day: 3, max_processes_per_day: 4, joined_date: '2023-03-15' },
    { id: 'DS-102', employee_code: 'DS-102', full_name: 'Rohan Deshmukh', email: 'rohan.deshmukh@datastraw.example', phone: '+91 98201 10102', designation: 'Pod Lead', pod_id: 'pod-beta', is_pod_lead: true, employment_status: 'active', preferred_weekly_off: 'Sunday', skills: ['CS', 'ACC', 'NDR', 'RET'], max_brands_per_day: 3, max_processes_per_day: 4, joined_date: '2023-04-02' },
    { id: 'DS-103', employee_code: 'DS-103', full_name: 'Ananya Kulkarni', email: 'ananya.kulkarni@datastraw.example', phone: '+91 98201 10103', designation: 'Pod Lead', pod_id: 'pod-gamma', is_pod_lead: true, employment_status: 'active', preferred_weekly_off: 'Saturday', skills: ['CS', 'ACC', 'NDR', 'RET'], max_brands_per_day: 3, max_processes_per_day: 4, joined_date: '2023-05-10' },
    { id: 'DS-104', employee_code: 'DS-104', full_name: 'Vikramaditya Rao', email: 'vikram.rao@datastraw.example', phone: '+91 98201 10104', designation: 'Pod Lead', pod_id: 'pod-delta', is_pod_lead: true, employment_status: 'active', preferred_weekly_off: 'Sunday', skills: ['CS', 'ACC', 'NDR', 'OTH'], max_brands_per_day: 3, max_processes_per_day: 4, joined_date: '2023-06-01' },

    // Pod Alpha — Luxe & Beauty (7 more = 8 total)
    { id: 'DS-105', employee_code: 'DS-105', full_name: 'Aarav Mehta', email: 'aarav.mehta@datastraw.example', phone: '+91 98201 10105', designation: 'Senior Brand Specialist', pod_id: 'pod-alpha', is_pod_lead: false, employment_status: 'active', preferred_weekly_off: 'Tuesday', skills: ['CS', 'ACC', 'NDR'], max_brands_per_day: 1, max_processes_per_day: 3, joined_date: '2024-01-12' },
    { id: 'DS-106', employee_code: 'DS-106', full_name: 'Kavya Sharma', email: 'kavya.sharma@datastraw.example', phone: '+91 98201 10106', designation: 'Brand Operations Specialist', pod_id: 'pod-alpha', is_pod_lead: false, employment_status: 'active', preferred_weekly_off: 'Sunday', skills: ['CS', 'NDR'], max_brands_per_day: 2, max_processes_per_day: 3, joined_date: '2024-02-19' },
    { id: 'DS-107', employee_code: 'DS-107', full_name: 'Kabir Joshi', email: 'kabir.joshi@datastraw.example', phone: '+91 98201 10107', designation: 'CX & Retention Specialist', pod_id: 'pod-alpha', is_pod_lead: false, employment_status: 'active', preferred_weekly_off: 'Wednesday', skills: ['CS', 'RET', 'ACC'], max_brands_per_day: 2, max_processes_per_day: 3, joined_date: '2024-03-04' },
    { id: 'DS-108', employee_code: 'DS-108', full_name: 'Diya Patel', email: 'diya.patel@datastraw.example', phone: '+91 98201 10108', designation: 'Senior CX Associate', pod_id: 'pod-alpha', is_pod_lead: false, employment_status: 'active', preferred_weekly_off: 'Monday', skills: ['CS', 'ACC'], max_brands_per_day: 2, max_processes_per_day: 3, joined_date: '2024-03-20' },
    { id: 'DS-109', employee_code: 'DS-109', full_name: 'Ishaan Verma', email: 'ishaan.verma@datastraw.example', phone: '+91 98201 10109', designation: 'CX & NDR Associate', pod_id: 'pod-alpha', is_pod_lead: false, employment_status: 'active', preferred_weekly_off: 'Thursday', skills: ['CS', 'NDR'], max_brands_per_day: 2, max_processes_per_day: 3, joined_date: '2024-04-15' },
    { id: 'DS-110', employee_code: 'DS-110', full_name: 'Nisha Reddy', email: 'nisha.reddy@datastraw.example', phone: '+91 98201 10110', designation: 'Conversion Specialist', pod_id: 'pod-alpha', is_pod_lead: false, employment_status: 'active', preferred_weekly_off: 'Friday', skills: ['CS', 'ACC', 'NDR'], max_brands_per_day: 2, max_processes_per_day: 3, joined_date: '2024-05-06' },
    { id: 'DS-111', employee_code: 'DS-111', full_name: 'Raghav Bansal', email: 'raghav.bansal@datastraw.example', phone: '+91 98201 10111', designation: 'Cross-Brand Backup Specialist', pod_id: 'pod-alpha', is_pod_lead: false, employment_status: 'active', preferred_weekly_off: 'Saturday', skills: ['CS', 'ACC', 'NDR', 'RET'], max_brands_per_day: 3, max_processes_per_day: 4, joined_date: '2024-06-11' },

    // Pod Beta — Apparel & Lifestyle (7 more = 8 total)
    { id: 'DS-112', employee_code: 'DS-112', full_name: 'Siddharth Iyer', email: 'siddharth.iyer@datastraw.example', phone: '+91 98201 10112', designation: 'Brand Operations Specialist', pod_id: 'pod-beta', is_pod_lead: false, employment_status: 'active', preferred_weekly_off: 'Sunday', skills: ['CS', 'NDR'], max_brands_per_day: 1, max_processes_per_day: 3, joined_date: '2024-01-22' },
    { id: 'DS-113', employee_code: 'DS-113', full_name: 'Tanvi Gupta', email: 'tanvi.gupta@datastraw.example', phone: '+91 98201 10113', designation: 'Senior Brand Specialist', pod_id: 'pod-beta', is_pod_lead: false, employment_status: 'active', preferred_weekly_off: 'Wednesday', skills: ['CS', 'ACC'], max_brands_per_day: 2, max_processes_per_day: 3, joined_date: '2024-02-05' },
    { id: 'DS-114', employee_code: 'DS-114', full_name: 'Arjun Malhotra', email: 'arjun.malhotra@datastraw.example', phone: '+91 98201 10114', designation: 'Brand Operations Specialist', pod_id: 'pod-beta', is_pod_lead: false, employment_status: 'active', preferred_weekly_off: 'Sunday', skills: ['CS', 'NDR'], max_brands_per_day: 2, max_processes_per_day: 3, joined_date: '2024-03-11' },
    { id: 'DS-115', employee_code: 'DS-115', full_name: 'Priya Menon', email: 'priya.menon@datastraw.example', phone: '+91 98201 10115', designation: 'Senior CX Specialist', pod_id: 'pod-beta', is_pod_lead: false, employment_status: 'active', preferred_weekly_off: 'Tuesday', skills: ['CS', 'ACC'], max_brands_per_day: 2, max_processes_per_day: 3, joined_date: '2024-04-03' },
    { id: 'DS-116', employee_code: 'DS-116', full_name: 'Karthik Sundaram', email: 'karthik.s@datastraw.example', phone: '+91 98201 10116', designation: 'CX & Conversion Associate', pod_id: 'pod-beta', is_pod_lead: false, employment_status: 'active', preferred_weekly_off: 'Thursday', skills: ['CS', 'ACC', 'NDR'], max_brands_per_day: 2, max_processes_per_day: 3, joined_date: '2024-05-14' },
    { id: 'DS-117', employee_code: 'DS-117', full_name: 'Sneha Bose', email: 'sneha.bose@datastraw.example', phone: '+91 98201 10117', designation: 'Retention Specialist', pod_id: 'pod-beta', is_pod_lead: false, employment_status: 'active', preferred_weekly_off: 'Saturday', skills: ['CS', 'RET'], max_brands_per_day: 2, max_processes_per_day: 3, joined_date: '2024-06-02' },
    { id: 'DS-118', employee_code: 'DS-118', full_name: 'Devansh Kapoor', email: 'devansh.kapoor@datastraw.example', phone: '+91 98201 10118', designation: 'Cross-Brand Backup Specialist', pod_id: 'pod-beta', is_pod_lead: false, employment_status: 'active', preferred_weekly_off: 'Monday', skills: ['CS', 'ACC', 'NDR', 'RET'], max_brands_per_day: 3, max_processes_per_day: 4, joined_date: '2024-07-08' },

    // Pod Gamma — Health & Wellness (7 more = 8 total)
    { id: 'DS-119', employee_code: 'DS-119', full_name: 'Aditya Chauhan', email: 'aditya.chauhan@datastraw.example', phone: '+91 98201 10119', designation: 'CX & Retention Specialist', pod_id: 'pod-gamma', is_pod_lead: false, employment_status: 'active', preferred_weekly_off: 'Sunday', skills: ['CS', 'RET'], max_brands_per_day: 2, max_processes_per_day: 3, joined_date: '2024-02-10' },
    { id: 'DS-120', employee_code: 'DS-120', full_name: 'Riya Kapoor', email: 'riya.kapoor@datastraw.example', phone: '+91 98201 10120', designation: 'Senior Brand Specialist', pod_id: 'pod-gamma', is_pod_lead: false, employment_status: 'active', preferred_weekly_off: 'Tuesday', skills: ['CS', 'ACC'], max_brands_per_day: 2, max_processes_per_day: 3, joined_date: '2024-03-01' },
    { id: 'DS-121', employee_code: 'DS-121', full_name: 'Harshvardhan Singh', email: 'harsh.singh@datastraw.example', phone: '+91 98201 10121', designation: 'Brand Operations Specialist', pod_id: 'pod-gamma', is_pod_lead: false, employment_status: 'active', preferred_weekly_off: 'Sunday', skills: ['CS', 'NDR'], max_brands_per_day: 2, max_processes_per_day: 3, joined_date: '2024-04-09' },
    { id: 'DS-122', employee_code: 'DS-122', full_name: 'Neha Aggarwal', email: 'neha.aggarwal@datastraw.example', phone: '+91 98201 10122', designation: 'Senior CX Associate', pod_id: 'pod-gamma', is_pod_lead: false, employment_status: 'active', preferred_weekly_off: 'Monday', skills: ['CS', 'ACC', 'RET'], max_brands_per_day: 2, max_processes_per_day: 3, joined_date: '2024-04-22' },
    { id: 'DS-123', employee_code: 'DS-123', full_name: 'Varun Khanna', email: 'varun.khanna@datastraw.example', phone: '+91 98201 10123', designation: 'Operations & NDR Associate', pod_id: 'pod-gamma', is_pod_lead: false, employment_status: 'active', preferred_weekly_off: 'Friday', skills: ['CS', 'NDR', 'ACC'], max_brands_per_day: 2, max_processes_per_day: 3, joined_date: '2024-05-18' },
    { id: 'DS-124', employee_code: 'DS-124', full_name: 'Shruti Mishra', email: 'shruti.mishra@datastraw.example', phone: '+91 98201 10124', designation: 'Shared Retention Specialist', pod_id: 'pod-gamma', is_pod_lead: false, employment_status: 'active', preferred_weekly_off: 'Sunday', skills: ['CS', 'RET', 'ACC'], max_brands_per_day: 3, max_processes_per_day: 4, joined_date: '2024-06-24' },
    { id: 'DS-125', employee_code: 'DS-125', full_name: 'Pranav Kulkarni', email: 'pranav.k@datastraw.example', phone: '+91 98201 10125', designation: 'Cross-Brand Backup Specialist', pod_id: 'pod-gamma', is_pod_lead: false, employment_status: 'active', preferred_weekly_off: 'Wednesday', skills: ['CS', 'ACC', 'NDR'], max_brands_per_day: 3, max_processes_per_day: 4, joined_date: '2024-08-05' },

    // Pod Delta — Home & Electronics (7 more = 8 total)
    { id: 'DS-126', employee_code: 'DS-126', full_name: 'Manish Tiwari', email: 'manish.tiwari@datastraw.example', phone: '+91 98201 10126', designation: 'Senior Brand Specialist', pod_id: 'pod-delta', is_pod_lead: false, employment_status: 'active', preferred_weekly_off: 'Thursday', skills: ['CS', 'NDR', 'OTH'], max_brands_per_day: 2, max_processes_per_day: 3, joined_date: '2024-01-18' },
    { id: 'DS-127', employee_code: 'DS-127', full_name: 'Pooja Chatterjee', email: 'pooja.c@datastraw.example', phone: '+91 98201 10127', designation: 'Brand Operations Specialist', pod_id: 'pod-delta', is_pod_lead: false, employment_status: 'active', preferred_weekly_off: 'Sunday', skills: ['CS', 'ACC'], max_brands_per_day: 2, max_processes_per_day: 3, joined_date: '2024-02-27' },
    { id: 'DS-128', employee_code: 'DS-128', full_name: 'Rahul Nair', email: 'rahul.nair@datastraw.example', phone: '+91 98201 10128', designation: 'Warranty & CX Specialist', pod_id: 'pod-delta', is_pod_lead: false, employment_status: 'active', preferred_weekly_off: 'Sunday', skills: ['CS', 'OTH', 'NDR'], max_brands_per_day: 2, max_processes_per_day: 3, joined_date: '2024-03-19' },
    { id: 'DS-129', employee_code: 'DS-129', full_name: 'Sakshi Jain', email: 'sakshi.jain@datastraw.example', phone: '+91 98201 10129', designation: 'Cross-Brand Backup Specialist', pod_id: 'pod-delta', is_pod_lead: false, employment_status: 'active', preferred_weekly_off: 'Tuesday', skills: ['CS', 'ACC', 'NDR', 'OTH'], max_brands_per_day: 3, max_processes_per_day: 4, joined_date: '2024-05-09' },
    { id: 'DS-130', employee_code: 'DS-130', full_name: 'Nikhil Bhatia', email: 'nikhil.bhatia@datastraw.example', phone: '+91 98201 10130', designation: 'Shared NDR Specialist', pod_id: 'pod-delta', is_pod_lead: false, employment_status: 'active', preferred_weekly_off: 'Saturday', skills: ['NDR', 'CS', 'OTH'], max_brands_per_day: 3, max_processes_per_day: 4, joined_date: '2024-06-15' },
    { id: 'DS-131', employee_code: 'DS-131', full_name: 'Aishwarya Menon', email: 'aishwarya.m@datastraw.example', phone: '+91 98201 10131', designation: 'Operations Associate', pod_id: 'pod-delta', is_pod_lead: false, employment_status: 'active', preferred_weekly_off: 'Wednesday', skills: ['CS', 'ACC', 'RET'], max_brands_per_day: 2, max_processes_per_day: 3, joined_date: '2024-07-22' },
    { id: 'DS-132', employee_code: 'DS-132', full_name: 'Kunal Saxena', email: 'kunal.saxena@datastraw.example', phone: '+91 98201 10132', designation: 'Operations Associate', pod_id: 'pod-beta', is_pod_lead: false, employment_status: 'on_notice', preferred_weekly_off: 'Friday', skills: ['CS', 'NDR', 'ACC'], max_brands_per_day: 2, max_processes_per_day: 3, joined_date: '2023-11-14' },
  ];

  // 15 Brands: 12 single_resource (80%) + 3 multi_resource (20%)
  const brands = [
    // Pod Alpha
    { id: 'BRD-01', brand_code: 'VGS', name: 'VelvetGlow Skincare', category: 'Skincare', description: 'Flagship clinical skincare brand requiring 365-day customer support SLA.', pod_id: 'pod-alpha', staffing_model: 'single_resource', operating_days: ALL_DAYS, operates_on_holidays: true, is_active: true },
    { id: 'BRD-02', brand_code: 'LMB', name: 'Lumina Botanics', category: 'Organic Beauty', description: 'Botanical hair & skin formulations with Mon–Sat fulfillment support.', pod_id: 'pod-alpha', staffing_model: 'single_resource', operating_days: MON_SAT, operates_on_holidays: false, is_active: true },
    { id: 'BRD-03', brand_code: 'AFR', name: 'Aura Fragrance Co', category: 'Fragrance', description: 'Luxury perfumes offering daily concierge support and weekday VIP retention.', pod_id: 'pod-alpha', staffing_model: 'single_resource', operating_days: ALL_DAYS, operates_on_holidays: true, is_active: true },
    { id: 'BRD-04', brand_code: 'SHC', name: 'Solstice Haircare', category: 'Haircare', description: 'High-volume D2C haircare brand with a 3-person shared operations team.', pod_id: 'pod-alpha', staffing_model: 'multi_resource', operating_days: ALL_DAYS, operates_on_holidays: true, is_active: true },

    // Pod Beta
    { id: 'BRD-05', brand_code: 'DRD', name: 'Drift Denim', category: 'Apparel', description: 'Contemporary denim label operating Monday through Saturday.', pod_id: 'pod-beta', staffing_model: 'single_resource', operating_days: MON_SAT, operates_on_holidays: false, is_active: true },
    { id: 'BRD-06', brand_code: 'KEW', name: 'Kora Ethnic Wear', category: 'Ethnic Fashion', description: 'Festive & everyday ethnic wear requiring 7-day CS coverage.', pod_id: 'pod-beta', staffing_model: 'single_resource', operating_days: ALL_DAYS, operates_on_holidays: true, is_active: true },
    { id: 'BRD-07', brand_code: 'SFW', name: 'Stride Footwear', category: 'Footwear', description: 'Athletic & casual footwear with heavy sizing/NDR exchange flows.', pod_id: 'pod-beta', staffing_model: 'single_resource', operating_days: MON_SAT, operates_on_holidays: false, is_active: true },
    { id: 'BRD-08', brand_code: 'UTA', name: 'UrbanThread Apparel', category: 'Apparel', description: 'Omnichannel streetwear brand managed by a 3-person pod squad.', pod_id: 'pod-beta', staffing_model: 'multi_resource', operating_days: ALL_DAYS, operates_on_holidays: true, is_active: true },

    // Pod Gamma
    { id: 'BRD-09', brand_code: 'VDG', name: 'Veda Greens', category: 'Wellness', description: 'Plant-based superfoods with weekday subscription retention programs.', pod_id: 'pod-gamma', staffing_model: 'single_resource', operating_days: MON_SAT, operates_on_holidays: false, is_active: true },
    { id: 'BRD-10', brand_code: 'ZSN', name: 'ZenSleep Naturals', category: 'Wellness', description: 'Sleep supplements brand with 365-day customer support.', pod_id: 'pod-gamma', staffing_model: 'single_resource', operating_days: ALL_DAYS, operates_on_holidays: true, is_active: true },
    { id: 'BRD-11', brand_code: 'PHL', name: 'PureHydrate Labs', category: 'Hydration', description: 'Electrolyte hydration mixes operating Mon–Sat with Sun & holiday off.', pod_id: 'pod-gamma', staffing_model: 'single_resource', operating_days: MON_SAT, operates_on_holidays: false, is_active: true },
    { id: 'BRD-12', brand_code: 'PFN', name: 'PulseFit Nutrition', category: 'Sports Nutrition', description: 'High-growth protein & performance brand with 2 core specialists.', pod_id: 'pod-gamma', staffing_model: 'multi_resource', operating_days: ALL_DAYS, operates_on_holidays: true, is_active: true },

    // Pod Delta
    { id: 'BRD-13', brand_code: 'VEA', name: 'VoltEdge Audio', category: 'Electronics', description: 'Wireless earbuds & audio accessories with 7-day support.', pod_id: 'pod-delta', staffing_model: 'single_resource', operating_days: ALL_DAYS, operates_on_holidays: true, is_active: true },
    { id: 'BRD-14', brand_code: 'TCH', name: 'TerraCraft Home', category: 'Home Decor', description: 'Handcrafted ceramic & linen decor operating Monday to Saturday.', pod_id: 'pod-delta', staffing_model: 'single_resource', operating_days: MON_SAT, operates_on_holidays: false, is_active: true },
    { id: 'BRD-15', brand_code: 'EKW', name: 'Ember Kitchenware', category: 'Kitchen', description: 'Cast-iron & cookware brand with warranty registration workflows.', pod_id: 'pod-delta', staffing_model: 'single_resource', operating_days: MON_SAT, operates_on_holidays: false, is_active: true },
  ];

  // Brand-specific processes (different schedules under the same brand!)
  const processes = [
    // BRD-01 VelvetGlow Skincare (Single: Aarav Mehta DS-105)
    { id: 'PRC-01', code: 'CS', name: 'Customer Support', description: '365-day omnichannel support for VelvetGlow.', brand_id: 'BRD-01', min_staffing: 1, priority: 1, incompatible_process_codes: [], is_active: true },
    { id: 'PRC-02', code: 'ACC', name: 'Abandoned Cart Conversion', description: 'Mon–Sat outbound recovery calls & WhatsApp nudges.', brand_id: 'BRD-01', min_staffing: 1, priority: 2, incompatible_process_codes: [], is_active: true },

    // BRD-02 Lumina Botanics (Single: Kavya Sharma DS-106)
    { id: 'PRC-03', code: 'CS', name: 'Customer Support', description: 'Mon–Sat customer queries (closed Sundays & holidays).', brand_id: 'BRD-02', min_staffing: 1, priority: 1, incompatible_process_codes: [], is_active: true },
    { id: 'PRC-04', code: 'NDR', name: 'Non-Delivery Report Management', description: 'Courier exception handling and address verification.', brand_id: 'BRD-02', min_staffing: 1, priority: 2, incompatible_process_codes: [], is_active: true },

    // BRD-03 Aura Fragrance Co (Single: Kabir Joshi DS-107)
    { id: 'PRC-05', code: 'CS', name: 'Customer Support', description: '365-day fragrance concierge.', brand_id: 'BRD-03', min_staffing: 1, priority: 1, incompatible_process_codes: [], is_active: true },
    { id: 'PRC-06', code: 'RET', name: 'Retention', description: 'Weekday VIP re-order & sample follow-ups.', brand_id: 'BRD-03', min_staffing: 1, priority: 3, incompatible_process_codes: [], is_active: true },

    // BRD-04 Solstice Haircare (Multi - 3 staff: Diya, Ishaan, Nisha)
    { id: 'PRC-07', code: 'CS', name: 'Customer Support', description: '7-day high-volume CS requiring min 2 agents.', brand_id: 'BRD-04', min_staffing: 2, priority: 1, incompatible_process_codes: [], is_active: true },
    { id: 'PRC-08', code: 'ACC', name: 'Abandoned Cart Conversion', description: 'Mon–Sat cart conversion outreach.', brand_id: 'BRD-04', min_staffing: 1, priority: 2, incompatible_process_codes: [], is_active: true },
    { id: 'PRC-09', code: 'NDR', name: 'Non-Delivery Report Management', description: 'Mon–Sat delivery recovery queue.', brand_id: 'BRD-04', min_staffing: 1, priority: 2, incompatible_process_codes: [], is_active: true },

    // BRD-05 Drift Denim (Single: Siddharth Iyer DS-112)
    { id: 'PRC-10', code: 'CS', name: 'Customer Support', description: 'Mon–Sat sizing, fit & order support.', brand_id: 'BRD-05', min_staffing: 1, priority: 1, incompatible_process_codes: [], is_active: true },
    { id: 'PRC-11', code: 'NDR', name: 'Non-Delivery Report Management', description: 'Mon–Sat COD confirmation & NDR queue.', brand_id: 'BRD-05', min_staffing: 1, priority: 2, incompatible_process_codes: [], is_active: true },

    // BRD-06 Kora Ethnic Wear (Single: Tanvi Gupta DS-113)
    { id: 'PRC-12', code: 'CS', name: 'Customer Support', description: '365-day styling & delivery support.', brand_id: 'BRD-06', min_staffing: 1, priority: 1, incompatible_process_codes: [], is_active: true },
    { id: 'PRC-13', code: 'ACC', name: 'Abandoned Cart Conversion', description: 'Mon–Sat festive cart outreach.', brand_id: 'BRD-06', min_staffing: 1, priority: 2, incompatible_process_codes: [], is_active: true },

    // BRD-07 Stride Footwear (Single: Arjun Malhotra DS-114)
    { id: 'PRC-14', code: 'CS', name: 'Customer Support', description: 'Mon–Sat size exchange & tracking support.', brand_id: 'BRD-07', min_staffing: 1, priority: 1, incompatible_process_codes: [], is_active: true },
    { id: 'PRC-15', code: 'NDR', name: 'Non-Delivery Report Management', description: 'Mon–Sat RTO prevention desk.', brand_id: 'BRD-07', min_staffing: 1, priority: 2, incompatible_process_codes: [], is_active: true },

    // BRD-08 UrbanThread Apparel (Multi - 3 staff: Priya, Karthik, Sneha)
    { id: 'PRC-16', code: 'CS', name: 'Customer Support', description: '365-day flagship CS queue (min 2 staff).', brand_id: 'BRD-08', min_staffing: 2, priority: 1, incompatible_process_codes: [], is_active: true },
    { id: 'PRC-17', code: 'ACC', name: 'Abandoned Cart Conversion', description: 'Mon–Sat checkout conversion.', brand_id: 'BRD-08', min_staffing: 1, priority: 2, incompatible_process_codes: [], is_active: true },
    { id: 'PRC-18', code: 'RET', name: 'Retention', description: 'Mon–Fri loyalty & drop notifications.', brand_id: 'BRD-08', min_staffing: 1, priority: 3, incompatible_process_codes: [], is_active: true },

    // BRD-09 Veda Greens (Single: Aditya Chauhan DS-119)
    { id: 'PRC-19', code: 'CS', name: 'Customer Support', description: 'Mon–Sat nutrition queries & shipping.', brand_id: 'BRD-09', min_staffing: 1, priority: 1, incompatible_process_codes: [], is_active: true },
    { id: 'PRC-20', code: 'RET', name: 'Retention', description: 'Mon–Fri subscription renewal calls.', brand_id: 'BRD-09', min_staffing: 1, priority: 2, incompatible_process_codes: [], is_active: true },

    // BRD-10 ZenSleep Naturals (Single: Riya Kapoor DS-120)
    { id: 'PRC-21', code: 'CS', name: 'Customer Support', description: '365-day wellness care desk.', brand_id: 'BRD-10', min_staffing: 1, priority: 1, incompatible_process_codes: [], is_active: true },
    { id: 'PRC-22', code: 'ACC', name: 'Abandoned Cart Conversion', description: 'Mon–Sat consultation & cart recovery.', brand_id: 'BRD-10', min_staffing: 1, priority: 2, incompatible_process_codes: [], is_active: true },

    // BRD-11 PureHydrate Labs (Single: Harshvardhan Singh DS-121)
    { id: 'PRC-23', code: 'CS', name: 'Customer Support', description: 'Mon–Sat order & flavor support.', brand_id: 'BRD-11', min_staffing: 1, priority: 1, incompatible_process_codes: [], is_active: true },
    { id: 'PRC-24', code: 'NDR', name: 'Non-Delivery Report Management', description: 'Mon–Fri delivery resolution.', brand_id: 'BRD-11', min_staffing: 1, priority: 2, incompatible_process_codes: [], is_active: true },

    // BRD-12 PulseFit Nutrition (Multi - 2 staff: Neha, Varun)
    { id: 'PRC-25', code: 'CS', name: 'Customer Support', description: '365-day sports nutrition support.', brand_id: 'BRD-12', min_staffing: 1, priority: 1, incompatible_process_codes: [], is_active: true },
    { id: 'PRC-26', code: 'ACC', name: 'Abandoned Cart Conversion', description: 'Mon–Sat cart conversion & bundles.', brand_id: 'BRD-12', min_staffing: 1, priority: 2, incompatible_process_codes: [], is_active: true },
    { id: 'PRC-27', code: 'NDR', name: 'Non-Delivery Report Management', description: 'Mon–Sat courier escalations.', brand_id: 'BRD-12', min_staffing: 1, priority: 2, incompatible_process_codes: [], is_active: true },

    // BRD-13 VoltEdge Audio (Single: Manish Tiwari DS-126)
    { id: 'PRC-28', code: 'CS', name: 'Customer Support', description: '365-day troubleshooting & ticket desk.', brand_id: 'BRD-13', min_staffing: 1, priority: 1, incompatible_process_codes: [], is_active: true },
    { id: 'PRC-29', code: 'NDR', name: 'Non-Delivery Report Management', description: 'Mon–Sat high-value electronics NDR.', brand_id: 'BRD-13', min_staffing: 1, priority: 2, incompatible_process_codes: [], is_active: true },

    // BRD-14 TerraCraft Home (Single: Pooja Chatterjee DS-127)
    { id: 'PRC-30', code: 'CS', name: 'Customer Support', description: 'Mon–Sat breakage claims & order care.', brand_id: 'BRD-14', min_staffing: 1, priority: 1, incompatible_process_codes: [], is_active: true },
    { id: 'PRC-31', code: 'ACC', name: 'Abandoned Cart Conversion', description: 'Mon–Sat interior consult follow-ups.', brand_id: 'BRD-14', min_staffing: 1, priority: 2, incompatible_process_codes: [], is_active: true },

    // BRD-15 Ember Kitchenware (Single: Rahul Nair DS-128)
    { id: 'PRC-32', code: 'CS', name: 'Customer Support', description: 'Mon–Sat cookware usage & care desk.', brand_id: 'BRD-15', min_staffing: 1, priority: 1, incompatible_process_codes: [], is_active: true },
    { id: 'PRC-33', code: 'OTH', name: 'Warranty & Claims Ops', description: 'Mon–Fri product warranty & replacement QA.', brand_id: 'BRD-15', min_staffing: 1, priority: 3, incompatible_process_codes: [], is_active: true },
  ];

  // Process-specific operating rules (demonstrating different schedules within the same brand!)
  const operating_rules = [
    // BRD-01 VelvetGlow Skincare: CS 7 days/holidays working, ACC Mon-Sat holidays off
    { id: 'OPR-01', brand_id: 'BRD-01', process_id: 'PRC-01', operating_days: ALL_DAYS, sunday_rule: 'working', holiday_rule: 'working', notes: '365-day CS SLA' },
    { id: 'OPR-02', brand_id: 'BRD-01', process_id: 'PRC-02', operating_days: MON_SAT, sunday_rule: 'off', holiday_rule: 'off', notes: 'No Sunday outbound calls' },
    // BRD-02 Lumina Botanics
    { id: 'OPR-03', brand_id: 'BRD-02', process_id: 'PRC-03', operating_days: MON_SAT, sunday_rule: 'off', holiday_rule: 'off', notes: 'Sun & public holidays off' },
    { id: 'OPR-04', brand_id: 'BRD-02', process_id: 'PRC-04', operating_days: MON_SAT, sunday_rule: 'off', holiday_rule: 'off', notes: 'Matches courier pickup days' },
    // BRD-03 Aura Fragrance Co
    { id: 'OPR-05', brand_id: 'BRD-03', process_id: 'PRC-05', operating_days: ALL_DAYS, sunday_rule: 'working', holiday_rule: 'working', notes: '365-day concierge' },
    { id: 'OPR-06', brand_id: 'BRD-03', process_id: 'PRC-06', operating_days: MON_FRI, sunday_rule: 'off', holiday_rule: 'off', notes: 'VIP calls weekdays only' },
    // BRD-04 Solstice Haircare
    { id: 'OPR-07', brand_id: 'BRD-04', process_id: 'PRC-07', operating_days: ALL_DAYS, sunday_rule: 'working', holiday_rule: 'working', notes: 'High volume — min 2 daily' },
    { id: 'OPR-08', brand_id: 'BRD-04', process_id: 'PRC-08', operating_days: MON_SAT, sunday_rule: 'off', holiday_rule: 'off', notes: 'Closed Sundays & holidays' },
    { id: 'OPR-09', brand_id: 'BRD-04', process_id: 'PRC-09', operating_days: MON_SAT, sunday_rule: 'off', holiday_rule: 'off', notes: 'Courier SLA Mon–Sat' },
    // BRD-05 Drift Denim
    { id: 'OPR-10', brand_id: 'BRD-05', process_id: 'PRC-10', operating_days: MON_SAT, sunday_rule: 'off', holiday_rule: 'off', notes: 'Standard Mon–Sat ops' },
    { id: 'OPR-11', brand_id: 'BRD-05', process_id: 'PRC-11', operating_days: MON_SAT, sunday_rule: 'off', holiday_rule: 'off', notes: 'Standard Mon–Sat NDR' },
    // BRD-06 Kora Ethnic Wear
    { id: 'OPR-12', brand_id: 'BRD-06', process_id: 'PRC-12', operating_days: ALL_DAYS, sunday_rule: 'working', holiday_rule: 'working', notes: 'Peak festive 365-day CS' },
    { id: 'OPR-13', brand_id: 'BRD-06', process_id: 'PRC-13', operating_days: MON_SAT, sunday_rule: 'off', holiday_rule: 'off', notes: 'ACC Mon–Sat' },
    // BRD-07 Stride Footwear
    { id: 'OPR-14', brand_id: 'BRD-07', process_id: 'PRC-14', operating_days: MON_SAT, sunday_rule: 'off', holiday_rule: 'off', notes: 'Closed Sundays & holidays' },
    { id: 'OPR-15', brand_id: 'BRD-07', process_id: 'PRC-15', operating_days: MON_SAT, sunday_rule: 'off', holiday_rule: 'off', notes: 'Closed Sundays & holidays' },
    // BRD-08 UrbanThread Apparel
    { id: 'OPR-16', brand_id: 'BRD-08', process_id: 'PRC-16', operating_days: ALL_DAYS, sunday_rule: 'working', holiday_rule: 'working', notes: '365-day CS min 2 staff' },
    { id: 'OPR-17', brand_id: 'BRD-08', process_id: 'PRC-17', operating_days: MON_SAT, sunday_rule: 'off', holiday_rule: 'off', notes: 'ACC Mon–Sat' },
    { id: 'OPR-18', brand_id: 'BRD-08', process_id: 'PRC-18', operating_days: MON_FRI, sunday_rule: 'off', holiday_rule: 'off', notes: 'Retention weekdays only' },
    // BRD-09 Veda Greens
    { id: 'OPR-19', brand_id: 'BRD-09', process_id: 'PRC-19', operating_days: MON_SAT, sunday_rule: 'off', holiday_rule: 'off', notes: 'Sun & holiday off' },
    { id: 'OPR-20', brand_id: 'BRD-09', process_id: 'PRC-20', operating_days: MON_FRI, sunday_rule: 'off', holiday_rule: 'off', notes: 'Renewals Mon–Fri' },
    // BRD-10 ZenSleep Naturals
    { id: 'OPR-21', brand_id: 'BRD-10', process_id: 'PRC-21', operating_days: ALL_DAYS, sunday_rule: 'working', holiday_rule: 'working', notes: '365-day care desk' },
    { id: 'OPR-22', brand_id: 'BRD-10', process_id: 'PRC-22', operating_days: MON_SAT, sunday_rule: 'off', holiday_rule: 'off', notes: 'Consult calls Mon–Sat' },
    // BRD-11 PureHydrate Labs
    { id: 'OPR-23', brand_id: 'BRD-11', process_id: 'PRC-23', operating_days: MON_SAT, sunday_rule: 'off', holiday_rule: 'off', notes: 'Sun & holiday off' },
    { id: 'OPR-24', brand_id: 'BRD-11', process_id: 'PRC-24', operating_days: MON_FRI, sunday_rule: 'off', holiday_rule: 'off', notes: 'NDR weekdays only' },
    // BRD-12 PulseFit Nutrition
    { id: 'OPR-25', brand_id: 'BRD-12', process_id: 'PRC-25', operating_days: ALL_DAYS, sunday_rule: 'working', holiday_rule: 'working', notes: '365-day CS' },
    { id: 'OPR-26', brand_id: 'BRD-12', process_id: 'PRC-26', operating_days: MON_SAT, sunday_rule: 'off', holiday_rule: 'off', notes: 'ACC Mon–Sat' },
    { id: 'OPR-27', brand_id: 'BRD-12', process_id: 'PRC-27', operating_days: MON_SAT, sunday_rule: 'off', holiday_rule: 'off', notes: 'NDR Mon–Sat' },
    // BRD-13 VoltEdge Audio
    { id: 'OPR-28', brand_id: 'BRD-13', process_id: 'PRC-28', operating_days: ALL_DAYS, sunday_rule: 'working', holiday_rule: 'working', notes: '365-day tech support' },
    { id: 'OPR-29', brand_id: 'BRD-13', process_id: 'PRC-29', operating_days: MON_SAT, sunday_rule: 'off', holiday_rule: 'off', notes: 'NDR Mon–Sat' },
    // BRD-14 TerraCraft Home
    { id: 'OPR-30', brand_id: 'BRD-14', process_id: 'PRC-30', operating_days: MON_SAT, sunday_rule: 'off', holiday_rule: 'off', notes: 'Sun & holiday off' },
    { id: 'OPR-31', brand_id: 'BRD-14', process_id: 'PRC-31', operating_days: MON_SAT, sunday_rule: 'off', holiday_rule: 'off', notes: 'Sun & holiday off' },
    // BRD-15 Ember Kitchenware
    { id: 'OPR-32', brand_id: 'BRD-15', process_id: 'PRC-32', operating_days: MON_SAT, sunday_rule: 'off', holiday_rule: 'off', notes: 'Sun & holiday off' },
    { id: 'OPR-33', brand_id: 'BRD-15', process_id: 'PRC-33', operating_days: MON_FRI, sunday_rule: 'off', holiday_rule: 'off', notes: 'Warranty QA weekdays' },
  ];

  // Coverage requirements derived from processes
  const coverage_requirements = processes.map((p, idx) => ({
    id: `COV-${String(idx + 1).padStart(2, '0')}`,
    brand_id: p.brand_id,
    process_id: p.id,
    day_of_week: null,
    min_staffing: p.min_staffing,
    preferred_staffing: p.min_staffing,
    is_mandatory: true,
  }));

  // Employee assignments (M:N employee <-> brand <-> process)
  let asgCounter = 1;
  const mkAsg = (employee_id, brand_id, process_id, assignment_role = 'primary', capacity_weight = 1) => ({
    id: `ASG-${String(asgCounter++).padStart(3, '0')}`,
    employee_id,
    brand_id,
    process_id,
    assignment_role,
    capacity_weight,
    is_active: true,
  });

  const employee_assignments = [
    // BRD-01 VelvetGlow Skincare — SINGLE PRIMARY: Aarav Mehta (DS-105)
    // Intentionally NO auto-backup mapped so approving Aarav's leave triggers a CRITICAL gap (Section 13!)
    mkAsg('DS-105', 'BRD-01', 'PRC-01', 'primary'),
    mkAsg('DS-105', 'BRD-01', 'PRC-02', 'primary'),

    // BRD-02 Lumina Botanics — Single: Kavya Sharma (DS-106)
    mkAsg('DS-106', 'BRD-02', 'PRC-03', 'primary'),
    mkAsg('DS-106', 'BRD-02', 'PRC-04', 'primary'),

    // BRD-03 Aura Fragrance Co — Single: Kabir Joshi (DS-107) + backup Raghav on CS
    mkAsg('DS-107', 'BRD-03', 'PRC-05', 'primary'),
    mkAsg('DS-107', 'BRD-03', 'PRC-06', 'primary'),
    mkAsg('DS-111', 'BRD-03', 'PRC-05', 'backup', 0.5),

    // BRD-04 Solstice Haircare — MULTI (3 staff: Diya, Ishaan, Nisha)
    mkAsg('DS-108', 'BRD-04', 'PRC-07', 'primary'),
    mkAsg('DS-109', 'BRD-04', 'PRC-07', 'primary'),
    mkAsg('DS-110', 'BRD-04', 'PRC-07', 'secondary'),
    mkAsg('DS-110', 'BRD-04', 'PRC-08', 'primary'),
    mkAsg('DS-109', 'BRD-04', 'PRC-09', 'primary'),

    // BRD-05 Drift Denim — Single: Siddharth Iyer (DS-112)
    mkAsg('DS-112', 'BRD-05', 'PRC-10', 'primary'),
    mkAsg('DS-112', 'BRD-05', 'PRC-11', 'primary'),

    // BRD-06 Kora Ethnic Wear — Single: Tanvi Gupta (DS-113) + backup Devansh
    mkAsg('DS-113', 'BRD-06', 'PRC-12', 'primary'),
    mkAsg('DS-113', 'BRD-06', 'PRC-13', 'primary'),
    mkAsg('DS-118', 'BRD-06', 'PRC-12', 'backup', 0.5),

    // BRD-07 Stride Footwear — Single: Arjun Malhotra (DS-114)
    mkAsg('DS-114', 'BRD-07', 'PRC-14', 'primary'),
    mkAsg('DS-114', 'BRD-07', 'PRC-15', 'primary'),

    // BRD-08 UrbanThread Apparel — MULTI (3 staff: Priya, Karthik, Sneha) + shared backup Devansh
    mkAsg('DS-115', 'BRD-08', 'PRC-16', 'primary'),
    mkAsg('DS-116', 'BRD-08', 'PRC-16', 'primary'),
    mkAsg('DS-117', 'BRD-08', 'PRC-16', 'secondary'),
    mkAsg('DS-116', 'BRD-08', 'PRC-17', 'primary'),
    mkAsg('DS-117', 'BRD-08', 'PRC-18', 'primary'),
    mkAsg('DS-118', 'BRD-08', 'PRC-16', 'backup', 0.5),

    // BRD-09 Veda Greens — Single: Aditya Chauhan (DS-119) + Shared Retention Shruti (DS-124)
    mkAsg('DS-119', 'BRD-09', 'PRC-19', 'primary'),
    mkAsg('DS-119', 'BRD-09', 'PRC-20', 'primary'),
    mkAsg('DS-124', 'BRD-09', 'PRC-20', 'secondary', 0.5),

    // BRD-10 ZenSleep Naturals — Single: Riya Kapoor (DS-120) + backup Pranav (DS-125)
    mkAsg('DS-120', 'BRD-10', 'PRC-21', 'primary'),
    mkAsg('DS-120', 'BRD-10', 'PRC-22', 'primary'),
    mkAsg('DS-125', 'BRD-10', 'PRC-21', 'backup', 0.5),

    // BRD-11 PureHydrate Labs — Single: Harshvardhan Singh (DS-121)
    mkAsg('DS-121', 'BRD-11', 'PRC-23', 'primary'),
    mkAsg('DS-121', 'BRD-11', 'PRC-24', 'primary'),

    // BRD-12 PulseFit Nutrition — MULTI (2 staff: Neha, Varun) + cross-brand Shruti & Pranav
    mkAsg('DS-122', 'BRD-12', 'PRC-25', 'primary'),
    mkAsg('DS-123', 'BRD-12', 'PRC-25', 'secondary'),
    mkAsg('DS-122', 'BRD-12', 'PRC-26', 'primary'),
    mkAsg('DS-123', 'BRD-12', 'PRC-27', 'primary'),
    mkAsg('DS-124', 'BRD-12', 'PRC-26', 'backup', 0.5),
    mkAsg('DS-125', 'BRD-12', 'PRC-27', 'backup', 0.5),

    // BRD-13 VoltEdge Audio — Single: Manish Tiwari (DS-126) + backup Sakshi (DS-129) & shared NDR Nikhil (DS-130)
    mkAsg('DS-126', 'BRD-13', 'PRC-28', 'primary'),
    mkAsg('DS-126', 'BRD-13', 'PRC-29', 'primary'),
    mkAsg('DS-129', 'BRD-13', 'PRC-28', 'backup', 0.5),
    mkAsg('DS-130', 'BRD-13', 'PRC-29', 'secondary', 0.5),

    // BRD-14 TerraCraft Home — Single: Pooja Chatterjee (DS-127)
    mkAsg('DS-127', 'BRD-14', 'PRC-30', 'primary'),
    mkAsg('DS-127', 'BRD-14', 'PRC-31', 'primary'),
    mkAsg('DS-131', 'BRD-14', 'PRC-31', 'backup', 0.5),

    // BRD-15 Ember Kitchenware — Single: Rahul Nair (DS-128) + shared NDR/OTH Nikhil (DS-130)
    mkAsg('DS-128', 'BRD-15', 'PRC-32', 'primary'),
    mkAsg('DS-128', 'BRD-15', 'PRC-33', 'primary'),
    mkAsg('DS-130', 'BRD-15', 'PRC-33', 'backup', 0.5),

    // Multi-brand cross-pod overflow backup assignments (demonstrates Pod Leads & cross-brand floaters)
    mkAsg('DS-111', 'BRD-04', 'PRC-08', 'backup', 0.5), // Raghav across Aura + Solstice
    mkAsg('DS-111', 'BRD-02', 'PRC-04', 'backup', 0.5), // Raghav across Lumina NDR
    mkAsg('DS-101', 'BRD-04', 'PRC-07', 'backup', 0.5), // Pod Alpha lead backup
    mkAsg('DS-102', 'BRD-08', 'PRC-16', 'backup', 0.5), // Pod Beta lead backup
    mkAsg('DS-103', 'BRD-12', 'PRC-25', 'backup', 0.5), // Pod Gamma lead backup
    mkAsg('DS-104', 'BRD-13', 'PRC-28', 'backup', 0.5), // Pod Delta lead backup
    mkAsg('DS-131', 'BRD-15', 'PRC-32', 'backup', 0.5), // Aishwarya across TerraCraft + Ember
    mkAsg('DS-129', 'BRD-14', 'PRC-30', 'backup', 0.5), // Sakshi across VoltEdge + TerraCraft
    mkAsg('DS-132', 'BRD-05', 'PRC-11', 'backup', 0.5), // Kunal (on notice) secondary on Drift Denim
  ];

  // Employee availability: fixed + rotating weekly offs
  const employee_availability = employees.map((emp) => {
    const rotatingMap = {
      'DS-108': ['Monday', 'Wednesday', 'Friday'],
      'DS-109': ['Thursday', 'Saturday', 'Sunday'],
      'DS-115': ['Tuesday', 'Thursday', 'Saturday'],
      'DS-116': ['Wednesday', 'Friday', 'Sunday'],
      'DS-122': ['Monday', 'Tuesday', 'Wednesday'],
      'DS-123': ['Friday', 'Saturday', 'Sunday'],
    };
    const isRotating = Boolean(rotatingMap[emp.id]);
    return {
      id: `AVL-${emp.id}`,
      employee_id: emp.id,
      weekly_off_days: [emp.preferred_weekly_off],
      is_rotating: isRotating,
      rotation_pattern: rotatingMap[emp.id] || [],
      rotation_anchor_date: isRotating ? '2026-12-01' : null,
      weekly_off_is_hard_constraint: false, // Soft preference by default — never overrides mandatory client coverage silently
      unavailable_dates: [],
      notes: isRotating
        ? `Rotates weekly across ${rotatingMap[emp.id].join(' → ')}`
        : `Prefers ${emp.preferred_weekly_off} off`,
    };
  });

  // Public Holidays (scoped brand/process applicability)
  const public_holidays = [
    {
      id: 'HOL-01',
      name: 'Christmas Day',
      holiday_date: '2026-12-25',
      description: 'Global holiday — Mon–Sat brands observe off; 365-day CS processes operate normally.',
      applies_to_all_brands: true,
      brand_ids: [],
      process_codes: [],
    },
    {
      id: 'HOL-02',
      name: 'Year-End Inventory Freeze',
      holiday_date: '2026-12-31',
      description: 'Brand-specific operational pause for selected home & apparel brands.',
      applies_to_all_brands: false,
      brand_ids: ['BRD-05', 'BRD-07', 'BRD-14', 'BRD-15'],
      process_codes: ['ACC', 'NDR', 'OTH'],
    },
    {
      id: 'HOL-03',
      name: "New Year's Day",
      holiday_date: '2027-01-01',
      description: 'National holiday — 365-day CS queues stay active; ACC/NDR/RET closed.',
      applies_to_all_brands: true,
      brand_ids: [],
      process_codes: [],
    },
    {
      id: 'HOL-04',
      name: 'Republic Day',
      holiday_date: '2027-01-26',
      description: 'National public holiday across India.',
      applies_to_all_brands: true,
      brand_ids: [],
      process_codes: [],
    },
  ];

  // Realistic Leave & Comp-Off Requests
  const leave_requests = [
    // Exact Section 13 Demo Scenario: Aarav Mehta (ONLY employee on VelvetGlow Skincare) pending Monday leave!
    {
      id: 'LVR-001',
      employee_id: 'DS-105',
      leave_type: 'leave',
      start_date: '2026-12-28',
      end_date: '2026-12-28',
      reason: 'Personal family appointment on Monday — requested coverage check for VelvetGlow Skincare.',
      status: 'pending',
      reviewed_by: null,
      reviewed_at: null,
      created_at: '2026-12-21T09:15:00Z',
    },
    // Approved leave causing a REAL genuine conflict on single-resource brand (Drift Denim — Siddharth Iyer)
    {
      id: 'LVR-002',
      employee_id: 'DS-112',
      leave_type: 'leave',
      start_date: '2026-12-23',
      end_date: '2026-12-24',
      reason: 'Medical checkup and recovery.',
      status: 'approved',
      reviewed_by: 'Ops Manager',
      reviewed_at: '2026-12-18T11:30:00Z',
      created_at: '2026-12-17T14:10:00Z',
    },
    // Multi-employee brand leave: Diya Patel (Solstice Haircare CS) — tests remaining team coverage
    {
      id: 'LVR-003',
      employee_id: 'DS-108',
      leave_type: 'leave',
      start_date: '2026-12-26',
      end_date: '2026-12-27',
      reason: 'Out-of-station wedding travel.',
      status: 'approved',
      reviewed_by: 'Meera Nair',
      reviewed_at: '2026-12-19T10:00:00Z',
      created_at: '2026-12-16T08:40:00Z',
    },
    // Multi-employee brand pending leave: Priya Menon (UrbanThread Apparel)
    {
      id: 'LVR-004',
      employee_id: 'DS-115',
      leave_type: 'leave',
      start_date: '2026-12-29',
      end_date: '2026-12-30',
      reason: 'Annual vacation balance.',
      status: 'pending',
      reviewed_by: null,
      reviewed_at: null,
      created_at: '2026-12-20T16:20:00Z',
    },
    // Approved comp-off: Ishaan Verma (earned for weekend campaign coverage)
    {
      id: 'LVR-005',
      employee_id: 'DS-109',
      leave_type: 'comp_off',
      start_date: '2026-12-22',
      end_date: '2026-12-22',
      reason: 'Comp-off for Black Friday extended CS shift.',
      status: 'approved',
      reviewed_by: 'Meera Nair',
      reviewed_at: '2026-12-15T12:00:00Z',
      created_at: '2026-12-14T10:05:00Z',
    },
    // Approved leave: Manish Tiwari (VoltEdge Audio) — backup Sakshi should pick up CS automatically
    {
      id: 'LVR-006',
      employee_id: 'DS-126',
      leave_type: 'leave',
      start_date: '2026-12-14',
      end_date: '2026-12-15',
      reason: 'Planned winter break.',
      status: 'approved',
      reviewed_by: 'Vikramaditya Rao',
      reviewed_at: '2026-12-08T09:00:00Z',
      created_at: '2026-12-05T13:20:00Z',
    },
    // Approved comp-off: Neha Aggarwal (PulseFit Nutrition)
    {
      id: 'LVR-007',
      employee_id: 'DS-122',
      leave_type: 'comp_off',
      start_date: '2026-12-18',
      end_date: '2026-12-18',
      reason: 'Comp-off for Sunday mega-sale shift.',
      status: 'approved',
      reviewed_by: 'Ananya Kulkarni',
      reviewed_at: '2026-12-11T15:00:00Z',
      created_at: '2026-12-10T11:30:00Z',
    },
    // Approved leave: Kabir Joshi (Aura Fragrance Co)
    {
      id: 'LVR-008',
      employee_id: 'DS-107',
      leave_type: 'leave',
      start_date: '2026-12-10',
      end_date: '2026-12-11',
      reason: 'Personal errand.',
      status: 'approved',
      reviewed_by: 'Meera Nair',
      reviewed_at: '2026-12-04T14:40:00Z',
      created_at: '2026-12-02T09:00:00Z',
    },
    // Pending comp-off: Karthik Sundaram
    {
      id: 'LVR-009',
      employee_id: 'DS-116',
      leave_type: 'comp_off',
      start_date: '2026-12-30',
      end_date: '2026-12-30',
      reason: 'Worked on Sunday drop launch.',
      status: 'pending',
      reviewed_by: null,
      reviewed_at: null,
      created_at: '2026-12-22T07:50:00Z',
    },
    // Rejected leave example
    {
      id: 'LVR-010',
      employee_id: 'DS-120',
      leave_type: 'leave',
      start_date: '2026-12-25',
      end_date: '2026-12-26',
      reason: 'Short trip request (overlaps peak 365-day CS period).',
      status: 'rejected',
      reviewed_by: 'Ananya Kulkarni',
      reviewed_at: '2026-12-12T17:15:00Z',
      created_at: '2026-12-10T09:20:00Z',
    },
    // Upcoming January leave
    {
      id: 'LVR-011',
      employee_id: 'DS-113',
      leave_type: 'leave',
      start_date: '2027-01-08',
      end_date: '2027-01-09',
      reason: 'Family function.',
      status: 'approved',
      reviewed_by: 'Rohan Deshmukh',
      reviewed_at: '2026-12-20T10:15:00Z',
      created_at: '2026-12-18T11:00:00Z',
    },
    // Approved leave causing holiday-week single-resource gap check on Ember Kitchenware
    {
      id: 'LVR-012',
      employee_id: 'DS-128',
      leave_type: 'leave',
      start_date: '2026-12-29',
      end_date: '2026-12-29',
      reason: 'Dental surgery follow-up.',
      status: 'approved',
      reviewed_by: 'Vikramaditya Rao',
      reviewed_at: '2026-12-20T14:25:00Z',
      created_at: '2026-12-19T12:10:00Z',
    },
  ];

  const activity_logs = [
    {
      id: 'ACT-001',
      action_type: 'roster_generated',
      entity_type: 'roster',
      entity_id: 'ROS-2026-12-company',
      summary: 'December 2026 company-wide roster initialized across 32 employees, 15 brands & 33 processes.',
      actor: 'RosterFlow Engine',
      created_at: '2026-12-22T18:30:00Z',
    },
    {
      id: 'ACT-002',
      action_type: 'leave_requested',
      entity_type: 'leave_request',
      entity_id: 'LVR-001',
      summary: 'Aarav Mehta requested leave for Mon, 28 Dec 2026 (sole primary on VelvetGlow Skincare).',
      actor: 'Aarav Mehta',
      created_at: '2026-12-21T09:15:00Z',
    },
    {
      id: 'ACT-003',
      action_type: 'leave_approved',
      entity_type: 'leave_request',
      entity_id: 'LVR-003',
      summary: 'Approved Diya Patel leave (26–27 Dec) — Solstice Haircare CS flagged for coverage check.',
      actor: 'Meera Nair',
      created_at: '2026-12-19T10:00:00Z',
    },
    {
      id: 'ACT-004',
      action_type: 'leave_approved',
      entity_type: 'leave_request',
      entity_id: 'LVR-002',
      summary: 'Approved Siddharth Iyer leave (23–24 Dec) — Drift Denim CS coverage alert generated.',
      actor: 'Ops Manager',
      created_at: '2026-12-18T11:30:00Z',
    },
  ];

  return {
    pods,
    employees,
    brands,
    processes,
    operating_rules,
    coverage_requirements,
    employee_assignments,
    employee_availability,
    public_holidays,
    leave_requests,
    rosters: [],
    roster_entries: [],
    roster_entry_assignments: [],
    scheduling_conflicts: [],
    activity_logs,
  };
}
