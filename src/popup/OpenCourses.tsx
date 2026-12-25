// What a blank tab says: nothing is read until the student opens a course. The course list on its
// own has no assignments in it, and a Crowdmark page opened before Markwise was installed isn't
// being read until it's refreshed.

import { EmptyState } from '../shared/ui/components';

const COURSES_URL = 'https://app.crowdmark.com/student/courses';

export function CrowdmarkLink({ primary }: { primary?: boolean }) {
  return (
    <a class={`mw-btn mw-btn--${primary ? 'primary' : 'secondary'}`} href={COURSES_URL} target="_blank" rel="noreferrer">
      Open Crowdmark
    </a>
  );
}

export function OpenCourses({ title }: { title: string }) {
  return (
    <EmptyState
      title={title}
      body="Click into each course on Crowdmark to load it. If Crowdmark was already open, refresh it first."
      action={<CrowdmarkLink primary />}
    />
  );
}
