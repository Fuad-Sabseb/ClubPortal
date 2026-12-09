import bcrypt from 'bcryptjs';
import { pool, withTransaction } from '../config/db.js';

interface SeedClub {
  name: string;
  slug: string;
  categorySlug: string;
  description: string;
  mission: string;
  isUmbrella?: boolean;
}

const CATEGORIES = [
  { name: 'Leadership & Governance', slug: 'leadership' },
  { name: 'Cultural & Arts', slug: 'cultural' },
  { name: 'Sports', slug: 'sports' },
  { name: 'Health & Wellness', slug: 'health' },
  { name: 'Science & Technology', slug: 'science-technology' },
  { name: 'Environment & Nature', slug: 'environment' },
  { name: 'Community & Volunteer', slug: 'community' },
  { name: 'Academic & Media', slug: 'academic-media' },
];

// All 20 official Jimma University clubs listed in Section 2.1 of OOSE final.pdf
const OFFICIAL_CLUBS: SeedClub[] = [
  {
    name: 'Student Union (Main/Umbrella Club)',
    slug: 'student-union',
    categorySlug: 'leadership',
    isUmbrella: true,
    description:
      'Central governing body coordinating, supervising, and supporting all 20 student clubs at Jimma University.',
    mission:
      'Ensure transparent club governance, policy alignment, and student representation across Jimma University.',
  },
  {
    name: 'Peace Forum Club',
    slug: 'peace-forum-club',
    categorySlug: 'leadership',
    description:
      'Promotes dialogue, conflict resolution, tolerance, and peaceful coexistence across campus communities.',
    mission: 'Foster campus harmony through constructive dialogue and peace-building initiatives.',
  },
  {
    name: 'GDASAO Club',
    slug: 'gdasao-club',
    categorySlug: 'cultural',
    description:
      "Oromo's Cultural, History and Language Development Club preserving heritage, literature, and cultural exchange.",
    mission:
      'Celebrate and preserve Oromo culture, history, and language within the Jimma University community.',
  },
  {
    name: 'Sport Club',
    slug: 'sport-club',
    categorySlug: 'sports',
    description:
      'Organizes intramural tournaments, athletics, football, basketball, and physical fitness activities for students.',
    mission: 'Promote teamwork, sportsmanship, and physical well-being across all faculties.',
  },
  {
    name: 'Library Club',
    slug: 'library-club',
    categorySlug: 'academic-media',
    description:
      'Encourages reading culture, peer study circles, book drives, and effective use of university academic resources.',
    mission: 'Build a vibrant culture of reading, research, and knowledge sharing.',
  },
  {
    name: 'International Student Club',
    slug: 'international-student-club',
    categorySlug: 'cultural',
    description:
      'Supports international students with campus integration, cross-cultural events, and peer mentorship.',
    mission: 'Connect international and local students through inclusive cultural exchange.',
  },
  {
    name: 'Cafe Club',
    slug: 'cafe-club',
    categorySlug: 'community',
    description:
      'Facilitates student feedback on campus dining services, hygiene awareness, and student welfare coordination.',
    mission: 'Enhance student welfare and constructive collaboration around campus dining life.',
  },
  {
    name: 'Charity Club',
    slug: 'charity-club',
    categorySlug: 'community',
    description:
      'Mobilizes student fundraising, clothing drives, and community support for underprivileged families in Jimma.',
    mission: 'Serve the Jimma community through compassionate student-led charity programs.',
  },
  {
    name: 'Green Area Club',
    slug: 'green-area-club',
    categorySlug: 'environment',
    description:
      'Leads campus beautification, tree planting campaigns, and sustainable green-space maintenance.',
    mission: 'Keep Jimma University campuses green, clean, and ecologically vibrant.',
  },
  {
    name: 'Red Cross Club',
    slug: 'red-cross-club',
    categorySlug: 'health',
    description:
      'Provides first-aid training, blood donation drives, disaster preparedness, and humanitarian outreach.',
    mission: 'Empower students with life-saving skills and humanitarian service.',
  },
  {
    name: 'Art Club',
    slug: 'art-club',
    categorySlug: 'cultural',
    description:
      'Showcases visual arts, theatre, poetry, music, and creative campus exhibitions.',
    mission: 'Nurture artistic expression and creative talent across the student body.',
  },
  {
    name: 'Volunteer Club',
    slug: 'volunteer-club',
    categorySlug: 'community',
    description:
      'Coordinates student volunteers for community-based education, tutoring, and public service projects.',
    mission: 'Channel student energy into impactful civic and community volunteering.',
  },
  {
    name: 'Career Development Club',
    slug: 'career-development-club',
    categorySlug: 'academic-media',
    description:
      'Hosts CV workshops, mock interviews, industry talks, and entrepreneurship readiness sessions.',
    mission: 'Prepare Jimma University graduates for competitive local and global careers.',
  },
  {
    name: 'Anti AIDS Movements Club',
    slug: 'anti-aids-movements-club',
    categorySlug: 'health',
    description:
      'Raises awareness on HIV/AIDS prevention, reproductive health, and stigma-free campus health education.',
    mission: 'Promote informed, healthy, and supportive campus lifestyles.',
  },
  {
    name: 'Gender Club',
    slug: 'gender-club',
    categorySlug: 'leadership',
    description:
      'Advocates for gender equality, female student empowerment, mentorship, and safe campus spaces.',
    mission: 'Advance equal opportunity, leadership, and inclusion for all students.',
  },
  {
    name: 'Peer Mediation Club',
    slug: 'peer-mediation-club',
    categorySlug: 'leadership',
    description:
      'Trains student mediators to resolve interpersonal disputes amicably and support peer counseling.',
    mission: 'Build a supportive campus culture through empathetic peer mediation.',
  },
  {
    name: 'Nature and Environmental Club',
    slug: 'nature-and-environmental-club',
    categorySlug: 'environment',
    description:
      'Focuses on biodiversity conservation, climate education, waste reduction, and environmental research.',
    mission: 'Champion environmental stewardship and sustainable practices at Jimma University.',
  },
  {
    name: 'Mini Media Club',
    slug: 'mini-media-club',
    categorySlug: 'academic-media',
    description:
      'Produces campus news broadcasts, event photography, student journalism, and audio-visual storytelling.',
    mission: 'Inform and connect the campus community through responsible student media.',
  },
  {
    name: 'Youth, Leadership, Ethics and Anti Corruption Club',
    slug: 'youth-leadership-ethics-anti-corruption-club',
    categorySlug: 'leadership',
    description:
      'Cultivates ethical leadership, civic integrity, transparency, and anti-corruption awareness among youth.',
    mission: 'Shape ethical, accountable future leaders committed to public integrity.',
  },
  {
    name: 'Science and Technology Club',
    slug: 'science-and-technology-club',
    categorySlug: 'science-technology',
    description:
      'Runs coding bootcamps, hackathons, robotics workshops, and applied engineering innovation projects.',
    mission: 'Accelerate technical innovation and practical problem-solving at JiT and Jimma University.',
  },
];

async function seed() {
  const defaultPasswordHash = await bcrypt.hash('Jusu@2026!', 10);

  await withTransaction(async (client) => {
    // 1. Seed categories
    const categoryIdBySlug = new Map<string, number>();
    for (const cat of CATEGORIES) {
      const res = await client.query<{ id: number }>(
        `INSERT INTO categories (name, slug)
         VALUES ($1, $2)
         ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [cat.name, cat.slug]
      );
      categoryIdBySlug.set(cat.slug, res.rows[0].id);
    }

    // 2. Seed core users across all roles
    const users = [
      {
        studentId: null,
        username: 'jusu_admin',
        fullName: 'JUSU Executive Admin',
        email: 'admin@ju.edu.et',
        role: 'student_union_admin',
        department: 'Jimma University Students Union',
      },
      {
        studentId: null,
        username: 'advisor_kuma',
        fullName: 'Mr. Kuma L.',
        email: 'kuma.advisor@ju.edu.et',
        role: 'faculty_advisor',
        department: 'Software Engineering',
      },
      {
        studentId: null,
        username: 'advisor_selam',
        fullName: 'Dr. Selamawit T.',
        email: 'selam.advisor@ju.edu.et',
        role: 'faculty_advisor',
        department: 'Social Sciences & Humanities',
      },
      {
        studentId: 'RU0908/17',
        username: 'fuad_sabseb',
        fullName: 'Fuad Sabseb',
        email: 'fuad.sabseb@ju.edu.et',
        role: 'student',
        department: 'Software Engineering',
      },
      {
        studentId: 'RU0021/17',
        username: 'abdi_demeke',
        fullName: 'Abdi Demeke',
        email: 'abdi.demeke@ju.edu.et',
        role: 'student',
        department: 'Software Engineering',
      },
      {
        studentId: 'RU0689/17',
        username: 'ekram_nuraddis',
        fullName: 'Ekram Nuraddis',
        email: 'ekram.nuraddis@ju.edu.et',
        role: 'student',
        department: 'Software Engineering',
      },
    ];

    const userIdByEmail = new Map<string, string>();
    for (const u of users) {
      const res = await client.query<{ id: string }>(
        `INSERT INTO users (student_id, username, full_name, email, password_hash, role, department)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name
         RETURNING id`,
        [u.studentId, u.username, u.fullName, u.email, defaultPasswordHash, u.role, u.department]
      );
      userIdByEmail.set(u.email, res.rows[0].id);
    }

    const advisor1Id = userIdByEmail.get('kuma.advisor@ju.edu.et')!;
    const advisor2Id = userIdByEmail.get('selam.advisor@ju.edu.et')!;
    const leaderUserId = userIdByEmail.get('fuad.sabseb@ju.edu.et')!;
    const treasurerUserId = userIdByEmail.get('ekram.nuraddis@ju.edu.et')!;
    const studentUserId = userIdByEmail.get('abdi.demeke@ju.edu.et')!;
    const adminUserId = userIdByEmail.get('admin@ju.edu.et')!;

    // 3. Seed all 20 clubs and assign >= 1 Faculty Advisor per club (BR-2)
    const clubIdBySlug = new Map<string, string>();
    for (let i = 0; i < OFFICIAL_CLUBS.length; i++) {
      const club = OFFICIAL_CLUBS[i];
      const categoryId = categoryIdBySlug.get(club.categorySlug) ?? null;

      const res = await client.query<{ id: string }>(
        `INSERT INTO clubs (name, slug, description, mission, category_id, is_umbrella)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (slug) DO UPDATE
           SET name = EXCLUDED.name,
               description = EXCLUDED.description,
               mission = EXCLUDED.mission,
               category_id = EXCLUDED.category_id,
               is_umbrella = EXCLUDED.is_umbrella
         RETURNING id`,
        [
          club.name,
          club.slug,
          club.description,
          club.mission,
          categoryId,
          Boolean(club.isUmbrella),
        ]
      );
      const clubId = res.rows[0].id;
      clubIdBySlug.set(club.slug, clubId);

      const assignedAdvisor = i % 2 === 0 ? advisor1Id : advisor2Id;
      await client.query(
        `INSERT INTO club_advisors (club_id, advisor_user_id)
         VALUES ($1, $2)
         ON CONFLICT (club_id, advisor_user_id) DO NOTHING`,
        [clubId, assignedAdvisor]
      );
    }

    // 4. Seed sample leadership & membership for Science and Technology Club + GDASAO Club
    const sciTechClubId = clubIdBySlug.get('science-and-technology-club')!;
    const gdasaoClubId = clubIdBySlug.get('gdasao-club')!;

    await client.query(
      `INSERT INTO memberships (user_id, club_id, club_role, status, reviewed_by, reviewed_at, joined_at)
       VALUES
         ($1, $2, 'president', 'active', $3, NOW(), NOW()),
         ($4, $2, 'treasurer', 'active', $3, NOW(), NOW()),
         ($5, $2, 'member', 'active', $1, NOW(), NOW()),
         ($5, $6, 'member', 'pending', NULL, NULL, NULL)
       ON CONFLICT DO NOTHING`,
      [leaderUserId, sciTechClubId, adminUserId, treasurerUserId, studentUserId, gdasaoClubId]
    );
  });

  console.log('Seed completed: 8 categories, 20 JUSU clubs, advisors, and sample users.');
}

seed()
  .then(async () => {
    await pool.end();
  })
  .catch(async (err) => {
    console.error('Seed failed:', err);
    await pool.end();
    process.exit(1);
  });
