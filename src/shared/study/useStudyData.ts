// Loads what the study tools read (`grades`, `courses`) and keeps it live. Read-only: the study
// tools never write storage. Owner: Agent E.

import { useEffect, useState } from 'preact/hooks';
import { getItem, onItemChanged, type StorageSchema } from '../storage';

export interface StudyData {
  grades: NonNullable<StorageSchema['grades']>;
  courses: NonNullable<StorageSchema['courses']>;
}

/** undefined until the first read finishes. */
export function useStudyData(): StudyData | undefined {
  const [data, setData] = useState<StudyData | undefined>();
  useEffect(() => {
    let alive = true;
    const reload = () =>
      void Promise.all([getItem('grades'), getItem('courses')])
        .then(([grades, courses]) => {
          if (alive) setData({ grades: grades ?? {}, courses: courses ?? {} });
        })
        .catch(() => {
          if (alive) setData({ grades: {}, courses: {} });
        });
    reload();
    const offs = [onItemChanged('grades', reload), onItemChanged('courses', reload)];
    return () => {
      alive = false;
      offs.forEach((off) => off());
    };
  }, []);
  return data;
}
