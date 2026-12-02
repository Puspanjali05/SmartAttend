import React, { useEffect, useMemo } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  CourseOption,
  DegreeOption,
  SchoolOption,
  SemesterOption,
} from '../contexts/AuthContext';
import { SelectField } from './SelectField';

export interface AcademicSelectionValue {
  schoolId: string;
  degreeId: string;
  courseId: string;
  semesterId: string;
}

export interface AcademicSelectionErrors {
  schoolId?: string;
  degreeId?: string;
  courseId?: string;
  semesterId?: string;
}

interface CascadingAcademicSelectProps {
  schools: SchoolOption[];
  degrees: DegreeOption[];
  courses: CourseOption[];
  semesters: SemesterOption[];
  value: AcademicSelectionValue;
  onChange: (next: AcademicSelectionValue) => void;
  errors?: AcademicSelectionErrors;
}

export const CascadingAcademicSelect: React.FC<CascadingAcademicSelectProps> = ({
  schools,
  degrees,
  courses,
  semesters,
  value,
  onChange,
  errors = {},
}) => {
  // 1. Valid School options
  const schoolOptions = useMemo(
    () => schools.map((s) => ({ value: String(s.id), label: s.name })),
    [schools]
  );

  // 2. Dependent Degree / Programme Type options for selected School
  const availableDegrees = useMemo(() => {
    if (!value.schoolId) return [];
    const schoolNum = Number(value.schoolId);
    const validDegreeIds = new Set(
      courses.filter((c) => c.schoolId === schoolNum).map((c) => c.degreeId)
    );
    return degrees.filter((d) => validDegreeIds.has(d.id));
  }, [courses, degrees, value.schoolId]);

  const degreeOptions = useMemo(
    () => availableDegrees.map((d) => ({ value: String(d.id), label: d.name })),
    [availableDegrees]
  );

  // 3. Dependent Branch / Course options for selected School + Degree
  const availableCourses = useMemo(() => {
    if (!value.schoolId || !value.degreeId) return [];
    const schoolNum = Number(value.schoolId);
    const degreeNum = Number(value.degreeId);
    return courses
      .filter((c) => c.schoolId === schoolNum && c.degreeId === degreeNum)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [courses, value.schoolId, value.degreeId]);

  const courseOptions = useMemo(
    () => availableCourses.map((c) => ({ value: String(c.id), label: c.name })),
    [availableCourses]
  );

  // Selected course determines configurable maximum semesters
  const selectedCourse = useMemo(
    () => availableCourses.find((c) => String(c.id) === value.courseId) || null,
    [availableCourses, value.courseId]
  );

  // 4. Semester options (1st Semester through 10th Semester)
  const availableSemesters = useMemo(() => {
    if (!selectedCourse) return [];
    return semesters
      .filter((s) => s.number >= 1 && s.number <= 10)
      .sort((a, b) => a.number - b.number);
  }, [semesters, selectedCourse]);

  const semesterOptions = useMemo(
    () => availableSemesters.map((s) => ({ value: String(s.id), label: s.name })),
    [availableSemesters]
  );

  // Prevent invalid or manually manipulated downstream selections
  useEffect(() => {
    if (schools.length === 0) return;

    const validSchool = !value.schoolId || schools.some((s) => String(s.id) === value.schoolId);
    if (!validSchool) {
      onChange({ schoolId: '', degreeId: '', courseId: '', semesterId: '' });
      return;
    }

    if (value.degreeId && !availableDegrees.some((d) => String(d.id) === value.degreeId)) {
      onChange({ ...value, degreeId: '', courseId: '', semesterId: '' });
      return;
    }

    if (value.courseId && !availableCourses.some((c) => String(c.id) === value.courseId)) {
      onChange({ ...value, courseId: '', semesterId: '' });
      return;
    }

    if (
      value.semesterId &&
      !availableSemesters.some((s) => String(s.id) === value.semesterId)
    ) {
      onChange({ ...value, semesterId: '' });
    }
  }, [
    schools,
    availableDegrees,
    availableCourses,
    availableSemesters,
    value,
    onChange,
  ]);

  const handleSchoolChange = (nextSchoolId: string) => {
    if (nextSchoolId && !schools.some((s) => String(s.id) === nextSchoolId)) return;
    onChange({
      schoolId: nextSchoolId,
      degreeId: '',
      courseId: '',
      semesterId: '',
    });
  };

  const handleDegreeChange = (nextDegreeId: string) => {
    if (!value.schoolId) return;
    if (nextDegreeId && !availableDegrees.some((d) => String(d.id) === nextDegreeId)) {
      return;
    }
    onChange({
      ...value,
      degreeId: nextDegreeId,
      courseId: '',
      semesterId: '',
    });
  };

  const handleCourseChange = (nextCourseId: string) => {
    if (!value.schoolId || !value.degreeId) return;
    if (nextCourseId && !availableCourses.some((c) => String(c.id) === nextCourseId)) {
      return;
    }
    onChange({
      ...value,
      courseId: nextCourseId,
      semesterId: '',
    });
  };

  const handleSemesterChange = (nextSemesterId: string) => {
    if (!value.courseId) return;
    if (
      nextSemesterId &&
      !availableSemesters.some((s) => String(s.id) === nextSemesterId)
    ) {
      return;
    }
    onChange({
      ...value,
      semesterId: nextSemesterId,
    });
  };

  const hasAnySelection = Boolean(
    value.schoolId || value.degreeId || value.courseId || value.semesterId
  );

  return (
    <section
      aria-labelledby="academic-info-heading"
      className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50/70 p-5 space-y-4"
    >
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <h3
            id="academic-info-heading"
            className="font-display text-sm font-bold text-slate-900"
          >
            Academic Information
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Select your School / Department, Degree / Programme Type, Branch / Course, and Semester in order.
          </p>
        </div>

        {hasAnySelection && (
          <button
            type="button"
            onClick={() =>
              onChange({
                schoolId: '',
                degreeId: '',
                courseId: '',
                semesterId: '',
              })
            }
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0B2545] whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* Four vertically arranged cascading dropdown fields */}
      <div className="space-y-4">
        <SelectField
          id="school_id"
          label="School / Department"
          required
          placeholder="Select School / Department"
          value={value.schoolId}
          options={schoolOptions}
          emptyMessage="No schools or departments are currently configured."
          error={errors.schoolId}
          onChange={handleSchoolChange}
        />

        <SelectField
          id="degree_id"
          label="Degree / Programme Type"
          required
          disabled={!value.schoolId}
          placeholder={
            value.schoolId
              ? 'Select Degree / Programme Type'
              : 'Select a School / Department first'
          }
          value={value.degreeId}
          options={degreeOptions}
          emptyMessage="No degree programmes are available under the selected school."
          error={errors.degreeId}
          onChange={handleDegreeChange}
        />

        <SelectField
          id="course_id"
          label="Branch / Course"
          required
          disabled={!value.degreeId}
          placeholder={
            value.degreeId
              ? 'Select Branch / Course'
              : 'Select a Degree / Programme Type first'
          }
          value={value.courseId}
          options={courseOptions}
          emptyMessage="No branch or course is available for this school and degree combination."
          error={errors.courseId}
          onChange={handleCourseChange}
        />

        <SelectField
          id="semester_id"
          label="Semester"
          required
          disabled={!value.courseId}
          placeholder={
            value.courseId
              ? 'Select Semester'
              : 'Select a Branch / Course first'
          }
          value={value.semesterId}
          options={semesterOptions}
          emptyMessage="No semester options configured for this programme."
          error={errors.semesterId}
          onChange={handleSemesterChange}
        />
      </div>
    </section>
  );
};
