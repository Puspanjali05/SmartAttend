import { Router } from 'express';
import { db } from '../../db/index.ts';
import {
  academicPrograms,
  courses,
  degrees,
  departments,
  schools,
  sections,
  semesters,
  systemSettings,
} from '../../db/schema.ts';
import { ensureDatabaseSeeded } from '../seed.ts';

const router = Router();

// GET /api/public/metadata (Populates registration dropdowns & institutional logo setting)
router.get('/metadata', async (_req, res) => {
  try {
    await ensureDatabaseSeeded();
    const [
      schoolRows,
      degreeRows,
      courseRows,
      depts,
      progs,
      sems,
      secs,
      settingsRows,
    ] = await Promise.all([
      db.select().from(schools).orderBy(schools.sortOrder, schools.name),
      db.select().from(degrees).orderBy(degrees.sortOrder, degrees.name),
      db.select().from(courses).orderBy(courses.name),
      db.select().from(departments).orderBy(departments.code),
      db.select().from(academicPrograms).orderBy(academicPrograms.code),
      db.select().from(semesters).orderBy(semesters.number),
      db.select().from(sections).orderBy(sections.name),
      db.select().from(systemSettings),
    ]);

    const settings: Record<string, string> = {};
    for (const r of settingsRows) settings[r.key] = r.value;

    return res.json({
      schools: schoolRows,
      degrees: degreeRows,
      courses: courseRows,
      departments: depts,
      programs: progs,
      semesters: sems,
      sections: secs,
      customLogoUrl: settings['custom_logo_data_url'] || null,
      institutionName:
        settings['institution_name'] ||
        'Odisha University of Technology and Research, Bhubaneswar',
    });
  } catch (error) {
    console.error('Public metadata error:', error);
    return res.status(500).json({ error: 'Failed to load university metadata.' });
  }
});

export default router;
