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

    // 5. Seed sample events, budgets, transactions, announcements, and tasks (idempotent)
    const existingEvents = await client.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM events WHERE club_id = $1`,
      [sciTechClubId]
    );
    if (existingEvents.rows[0]?.count === '0') {
      await client.query(
        `INSERT INTO events (
           club_id, created_by, title, description, location,
           start_time, end_time, is_major, capacity, status,
           advisor_reviewed_by, advisor_reviewed_at, union_reviewed_by, union_reviewed_at
         )
         VALUES
           (
             $1, $2, 'JiT Annual Hackathon 2026',
             '48-hour software engineering hackathon open to all Jimma University students.',
             'JiT Main Auditorium',
             NOW() + INTERVAL '7 days', NOW() + INTERVAL '9 days',
             TRUE, 150, 'approved',
             $3, NOW(), $4, NOW()
           ),
           (
             $1, $2, 'TypeScript & PostgreSQL Bootcamp',
             'Hands-on full-stack workshop for club members.',
             'JiT Lab 204',
             NOW() + INTERVAL '14 days', NOW() + INTERVAL '14 days' + INTERVAL '3 hours',
             FALSE, 40, 'pending_advisor',
             NULL, NULL, NULL, NULL
           )`,
        [sciTechClubId, leaderUserId, advisor1Id, adminUserId]
      );
    }

    const existingBudgets = await client.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM budget_requests WHERE club_id = $1`,
      [sciTechClubId]
    );
    if (existingBudgets.rows[0]?.count === '0') {
      const budgetRes = await client.query<{ id: string }>(
        `INSERT INTO budget_requests (
           club_id, submitted_by, title, description, requested_amount, approved_amount,
           semester, status, advisor_reviewed_by, advisor_reviewed_at, union_reviewed_by, union_reviewed_at
         )
         VALUES (
           $1, $2, 'Hackathon Prizes & Refreshments',
           'Funding for winning team awards and participant meals.',
           8000, 7500, '2026-Spring', 'approved', $3, NOW(), $4, NOW()
         )
         RETURNING id`,
        [sciTechClubId, treasurerUserId, advisor1Id, adminUserId]
      );

      await client.query(
        `INSERT INTO financial_transactions (
           club_id, budget_request_id, recorded_by, tx_type, amount,
           category, description, tx_date, reported_to_union
         )
         VALUES
           ($1, $2, $3, 'income', 7500, 'JUSU Grant', 'Approved hackathon grant disbursement', CURRENT_DATE, TRUE),
           ($1, $2, $3, 'expense', 2400, 'Catering', 'Refreshments deposit for hackathon', CURRENT_DATE, FALSE)`,
        [sciTechClubId, budgetRes.rows[0].id, treasurerUserId]
      );
    }

    const existingAnn = await client.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM announcements WHERE club_id = $1`,
      [sciTechClubId]
    );
    if (existingAnn.rows[0]?.count === '0') {
      await client.query(
        `INSERT INTO announcements (club_id, author_id, title, body, audience)
         VALUES
           ($1, $2, 'Welcome to Spring 2026 Semester!', 'Weekly coding sessions resume every Thursday at 2:00 PM in JiT Lab 204.', 'public'),
           ($1, $2, 'Hackathon Volunteers Needed', 'Active members interested in organizing logistics should check the Tasks board.', 'members_only')`,
        [sciTechClubId, leaderUserId]
      );
    }

    const existingTasks = await client.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM club_tasks WHERE club_id = $1`,
      [sciTechClubId]
    );
    if (existingTasks.rows[0]?.count === '0') {
      await client.query(
        `INSERT INTO club_tasks (club_id, assigned_to, created_by, title, description, status, due_date)
         VALUES
           ($1, $2, $3, 'Finalize Hackathon Judging Rubric', 'Share scoring criteria with Faculty Advisor.', 'in_progress', CURRENT_DATE + 3),
           ($1, $4, $3, 'Collect Catering Receipts', 'Upload all signed vendor receipts to Finance.', 'todo', CURRENT_DATE + 5)`,
        [sciTechClubId, studentUserId, leaderUserId, treasurerUserId]
      );
    }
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
