// Syllabus import: grading sections in the layouts Canadian universities use. Each sample is a
// short rewrite of a layout seen in public course outlines (the school is named for context);
// "\t" is a column gap, as src/syllabus/extract.ts writes it for PDFs.
import { describe, expect, it } from 'vitest';
import { parseSyllabus, readDropLowest } from '../src/shared/grades/syllabus';
import { linesFromItems } from '../src/syllabus/extract';

/** "Quizzes 20 d1" per category of a scheme. */
const show = (cs: { name: string; weightPercent: number; dropLowest: number }[] | undefined) =>
  (cs ?? []).map((c) => `${c.name} ${c.weightPercent}${c.dropLowest ? ` d${c.dropLowest}` : ''}`);
const best = (text: string) => show(parseSyllabus(text).best?.categories);
const schemes = (text: string) => parseSyllabus(text).schemes.map((s) => show(s.categories));

describe('one row per component', () => {
  it('names Markwise has never seen count when the rows add up to 100% (Alberta, UBC)', () => {
    expect(best('Course component\t% of final grade\nWeBWorK\t9%\nStudio hours\t11%\nMidterm\t30%\nFinal Exam\t50%')).toEqual([
      'WeBWorK 9', 'Studio hours 11', 'Midterm 30', 'Final Exam 50',
    ]);
  });
  it('a count before the name (Rotman, McMaster)', () => {
    expect(best('Participation 10%\n4 Homework Assignments 20% See class schedule\nMid-Term Test 30%\nFinal Exam 40%')).toEqual([
      'Participation 10', 'Homework Assignments 20', 'Mid-Term Test 30', 'Final Exam 40',
    ]);
  });
  it('dates and week numbers stay out of the name (TMU, Calgary)', () => {
    expect(best('Lab/Homework\t1-10\t10%\t2-11\nMidterm Exam\t6\t40%\t7\nFinal Exam\tTBA\t50%\tTBD\nFinal Grade\t100%')).toEqual([
      'Lab/Homework 10', 'Midterm Exam 40', 'Final Exam 50',
    ]);
    expect(best('Assignment 1 Sept 20 20%\nMidterm Oct 25 30%\nFinal Exam TBD 50%')).toEqual(['Assignment 1 20', 'Midterm 30', 'Final Exam 50']);
  });
  it('the percent comes first, with a subtotal line (SFU, UBC)', () => {
    expect(best('60% final examination\n40% term mark, which consists of:\n25% WeBWorK assignments\n15% In-class midterm')).toEqual([
      'Final examination 60', 'WeBWorK assignments 25', 'In-class midterm 15',
    ]);
  });
  it('a per-item weight is multiplied by how many there are (McMaster)', () => {
    expect(best('10 Assignments - 1.5% Each\n2 Tests - 20% Each\nFinal Exam - 45%')).toEqual(['Assignments 15', 'Tests 40', 'Final Exam 45']);
  });
  it('a bonus row is left out, with a note (TMU)', () => {
    const r = parseSyllabus('Quizzes 24%\nParticipation 16%\nAssignments 60%\nTedPoints participation (bonus) 5%\nTotal 100%');
    expect(show(r.best?.categories)).toEqual(['Quizzes 24', 'Participation 16', 'Assignments 60']);
    expect(r.warnings.join(' ')).toMatch(/bonus/i);
  });
});

describe('weights in brackets', () => {
  it('headings with text under them (Lethbridge, Yukon)', () => {
    expect(best('Tutorials (15%)\nDone in groups, submitted on Crowdmark.\nWork is graded on a 2 point scale.\nTests (40%)\nThree tests.\nFinal exam (45%)')).toEqual([
      'Tutorials 15', 'Tests 40', 'Final exam 45',
    ]);
  });
  it('bullets with a note after the name (Toronto)', () => {
    expect(best('- Online Homework , submitted via Webwork (25%)\n- Term Test , taken in Week 8 (30%)\n- Final Exam (45%)')).toEqual([
      'Online Homework 25', 'Term Test 30', 'Final Exam 45',
    ]);
  });
  it('a spelled-out count (Manitoba)', () => {
    expect(best('Six UMLearn quizzes (20%)\nFour unit tests (Crowdmark) (40%)\nA three hour final examination (40%)')).toEqual([
      'UMLearn quizzes 20', 'Unit tests 40', 'Final examination 40',
    ]);
  });
});

describe('weights in sentences', () => {
  it('a list wrapped over lines (UBC)', () => {
    expect(best('Course mark will be based on main homework assignments (10%), other homework assignments\n(5%), quizzes (55%), and the final exam (30%). The final covers everything.')).toEqual([
      'Main homework assignments 10', 'Other homework assignments 5', 'Quizzes 55', 'Final exam 30',
    ]);
  });
  it('a list on one line, names or percents first (Carleton, SFU)', () => {
    expect(best('Tests : 35 %. Assignments : 40 %. Final Exam : 25 %.')).toEqual(['Tests 35', 'Assignments 40', 'Final Exam 25']);
    expect(best('Grading:\t10% Quizzes, 20% Midterm 1, 20% Midterm 2, 50% Final')).toEqual(['Quizzes 10', 'Midterm 1 20', 'Midterm 2 20', 'Final 50']);
  });
  it('"is worth" sentences (Victoria)', () => {
    expect(best('In-class exercises are worth 40% of the final grade.\nThere are two midterms, each worth 15% of the grade (30% in total), held in person.\nThe final exam is worth 30% of the final grade.')).toEqual([
      'In-class exercises 40', 'Midterms 30', 'Final exam 30',
    ]);
  });
  it('"each" with no count, worked out from the other weights (UBC)', () => {
    expect(best('Your grade is based on assignments (30%), midterm tests (10% each) and the exam (50%).')).toEqual(['Assignments 30', 'Midterm tests 20', 'Exam 50']);
  });
});

describe('name and weight on different lines', () => {
  it('alternating lines', () => {
    expect(best('Assignments\n20%\nMidterm\n30%\nFinal Exam\n50%')).toEqual(['Assignments 20', 'Midterm 30', 'Final Exam 50']);
  });
  it('a wrapped table cell (Western, Toronto)', () => {
    expect(best('Homework\tasynchronous, via\tweighted\n16% of final grade. October 25,\nQuizzes\tOnline\tDue dates\ntotaling 14% of final\nMidterm Test\tIn-person\t30%\nFinal Exam\tIn-person\t40%\tTBA')).toEqual([
      'Homework 16', 'Quizzes 14', 'Midterm Test 30', 'Final Exam 40',
    ]);
  });
  it('a wrapped name in the left column (Lethbridge)', () => {
    expect(best('Online\tWhenever a topic\nHomework\tproblems are available\n(45%)\tcan complete\nTests (55%)\tFive tests')).toEqual(['Online Homework 45', 'Tests 55']);
  });
});

describe('other units', () => {
  it('plain numbers under a "Weight (%)" heading', () => {
    expect(best('Component\tWeight (%)\nAssignments\t20\nMidterm\t30\nFinal Exam\t50')).toEqual(['Assignments 20', 'Midterm 30', 'Final Exam 50']);
  });
  it('points, turned into percents', () => {
    expect(best('Homework 200 points\nMidterm 300 points\nFinal 500 points\nTotal 1000 points')).toEqual(['Homework 20', 'Midterm 30', 'Final 50']);
  });
  it('the word "percent"', () => {
    expect(best('Homework 20 percent\nMidterm 30 percent\nFinal 50 per cent')).toEqual(['Homework 20', 'Midterm 30', 'Final 50']);
  });
});

describe('several schemes', () => {
  it('side by side in columns (McMaster, Victoria)', () => {
    expect(schemes('Assessment\tScheme A\tScheme B\nHomework (best 8 of 10)\t20%\t20%\n2 Term Tests\t40% (20% each)\t20% (best of 2)\nFinal Examination\t40%\t60%')).toEqual([
      ['Homework 20 d2', 'Term Tests 40', 'Final Examination 40'],
      ['Homework 20 d2', 'Term Tests 20', 'Final Examination 60'],
    ]);
    expect(schemes('Participation 20% N/A\nMidterms 20% x 2 25% x 2\nFinal Exam 40% 50%')).toEqual([
      ['Participation 20', 'Midterms 40', 'Final Exam 40'],
      ['Midterms 50', 'Final Exam 50'],
    ]);
  });
  it('one after the other', () => {
    expect(schemes('Weight 1\nFinal Examination\n40%\nQuizzes 60%\nWeight 2\nFinal Examination\n60%\nQuizzes 40%')).toEqual([
      ['Final Examination 40', 'Quizzes 60'],
      ['Final Examination 60', 'Quizzes 40'],
    ]);
  });
});

describe('other percents in the outline are not weights', () => {
  it('policies, rubrics, letter grades and passing rules', () => {
    expect(best(`Labs 25%
Project 10%
Midterm Exam 25%
Final Exam 40%
Course TOTAL: 100%
Students need 50% in the combined Laboratory components.
Evaluation of Lab Project (8%):
- 1.0% Report quality
Assessments worth more than 30% of the grade need documentation.
A+ 90-100% A 85-89% A- 80-84%
Late assignments lose 20% per day.`)).toEqual(['Labs 25', 'Project 10', 'Midterm Exam 25', 'Final Exam 40']);
  });
  it('still warns when no group of weights adds up', () => {
    const r = parseSyllabus('Homework 10%\nQuizzes 10%\nMidterm exam 25%\nTerm Project 20%\nFinal Exam 30%');
    expect(r.best?.total).toBe(95);
    expect(r.warnings[0]).toContain('95%');
  });
});

describe('drop rules', () => {
  it.each([
    ['The two lowest quizzes are dropped.', 2],
    ['we will drop your lowest six scores from this category', 6],
    ['we will take your best five quiz scores out of the nine available', 4],
    ['The best 10 out of the 11 tests will count', 1],
    ['Best Six of Eight', 2],
    ['Your lowest homework grade (based on %) will be dropped', 1],
    ['No lowest-grade tutorial will be dropped', 0],
    ['The lowest quiz will not be dropped', 0],
  ])('%s -> %i', (text, want) => expect(readDropLowest(text)).toBe(want));

  it('are read from the section about the component (Toronto)', () => {
    expect(best(`- Online Homework (40%)
- Final Exam (60%)
Online Homework (40%). Practice problems.
There are no extensions. Instead, we will drop
your lowest three scores.
Final Exam (60%). Cumulative.`)).toEqual(['Online Homework 40 d3', 'Final Exam 60']);
  });
  it('apply to every component they name (Lethbridge)', () => {
    const table = 'Homework (15%)\nTutorials (15%)\nUnit tests (30%)\nFinal exam (40%)\n';
    expect(best(`${table}For tutorials and homework, your lowest two grades will be dropped.`)).toEqual(['Homework 15 d2', 'Tutorials 15 d2', 'Unit tests 30', 'Final exam 40']);
    expect(best(`${table}In each grade category except for tests, I will drop your lowest score.`)).toEqual(['Homework 15 d1', 'Tutorials 15 d1', 'Unit tests 30', 'Final exam 40']);
  });
  it('do not leak into the row above (Western)', () => {
    expect(best('Assignments 30%\nQuizzes (best 10 out of 11) 30%\nFinal Exam 40%')).toEqual(['Assignments 30', 'Quizzes 30 d1', 'Final Exam 40']);
  });
  it('"best 5" without a total is pointed out, not guessed (McMaster)', () => {
    const r = parseSyllabus('Weekly quizzes (best 5) 40%\nFinal Exam 60%');
    expect(show(r.best?.categories)).toEqual(['Weekly quizzes 40', 'Final Exam 60']);
    expect(r.warnings.join(' ')).toMatch(/best 5/i);
  });
});

describe('look-alikes that also add up to 100%', () => {
  it('two tables side by side with different names (Guelph)', () => {
    expect(schemes('Scheme 1\tScheme 2\nClickers: 5%\tClickers: 5%\n2 Assignments:\t10%\t2 Assignments:\t10%\nTest 1:\t25%\tBest Test:\t30%\nTest 2:\t30%\tWorst Test:\t15%\nFinal Exam:\t30%\tFinal Exam\t40%\nTOTAL\t100%\tTOTAL\t100%')).toEqual([
      ['Clickers 5', 'Assignments 10', 'Test 1 25', 'Test 2 30', 'Final Exam 30'],
      ['Clickers 5', 'Assignments 10', 'Best Test 30', 'Worst Test 15', 'Final Exam 40'],
    ]);
  });
  it('a table wins over numbers in the notes beside it (Toronto)', () => {
    expect(best('Prepare Exercises\t5%\nPerform Exercises\t5%\nQuizzes\t15%\tFive quizzes, worth 3% each.\nThree assignments: A1 (4%), A2 (8%), A3 (8%)\nAssignments\t20%\nTwo research surveys, each worth 0.5%. Dates TBA\nResearch surveys\t1%\nTerm Test\t15%\nFinal Examination\t39%')).toEqual([
      'Prepare Exercises 5', 'Perform Exercises 5', 'Quizzes 15', 'Assignments 20', 'Research surveys 1', 'Term Test 15', 'Final Examination 39',
    ]);
  });
  it('a combined row wins over its parts in a sentence (Western)', () => {
    expect(best('Test 1 is worth 20%\nand Test 2 is worth 30%.\nThe overall course grade will be calculated as listed below:\n• Tests 1 and 2: 20 + 30 = 50%\n• Final Exam: 50%')).toEqual(['Tests 1 and 2 50', 'Final Exam 50']);
  });
  it('a breakdown inside one component (Toronto)', () => {
    expect(best('Assignments\t20% (4% each)\nMidterm Test\t15%\nFinal presentation: 14%\nWeekly progress: 5%\nGroup Project\t30%\nPeer feedback: 1%\nFinal Exam\t35%')).toEqual(['Assignments 20', 'Midterm Test 15', 'Group Project 30', 'Final Exam 35']);
  });
  it('policy sentences after the table (Waterloo)', () => {
    const r = parseSyllabus('Component\tValue\nTests\t50%\nAssignments\t40%\nLecture Quizzes\t10%\nIf the project mark is greater, the project\nis worth 10% and the tests are worth 40% of their final grade.\nProject\t60%\nAssignments\t20%\nTests\t20%');
    expect(r.schemes.map((s) => show(s.categories))).toEqual([
      ['Tests 50', 'Assignments 40', 'Lecture Quizzes 10'],
      ['Project 60', 'Assignments 20', 'Tests 20'],
    ]);
  });
  it('a floating weight is kept when the total needs it (Western)', () => {
    expect(best('Quizzes\t10%\nTerm Test\t30%\nFinal Exam\t50%\nBonus*\t10%\tyour best test counts more')).toEqual(['Quizzes 10', 'Term Test 30', 'Final Exam 50', 'Bonus 10']);
  });
  it('says so when two readings fit equally well', () => {
    const r = parseSyllabus('Labs 20%\nMidterm 30%\nFinal 50%\nEssay 20%');
    expect(show(r.best?.categories)).toEqual(['Labs 20', 'Midterm 30', 'Final 50']);
    expect(r.warnings.join(' ')).toMatch(/more than one/i);
  });
});

describe('sentences and wrapped cells', () => {
  it('"There will be an exam (40%)" (Waterloo)', () => {
    expect(best('There will be 4 homework assignments, each worth 10% of your final grade.\nThere will be an oral examination, worth 20%, held in class.\nThere will be one in-person final written exam (40%).')).toEqual(['Homework assignments 40', 'Oral examination 20', 'Final written exam 40']);
  });
  it('a name wrapped inside its cell (Toronto)', () => {
    expect(best('Weekly Quercus\t15% (3% each;\nQuizzes will be open for 10 minutes\nReview Quizzes\tbest 5 of 9)\nMidterm Test\t35%\nFinal Exam\t50%')).toEqual(['Weekly Quercus Review Quizzes 15 d4', 'Midterm Test 35', 'Final Exam 50']);
  });
  it('"top 75% of marks" is not a count (Waterloo)', () => {
    expect(parseSyllabus('Tutorial Activities 10% (top 75% of tutorial marks)\nMidterm 40%\nFinal exam 50%').warnings).toEqual([]);
  });
  it('a note between the name and its weight (UBC)', () => {
    expect(best('Homework\t30%\nMidterm\t30%\nFinal Exam (you must pass the\nTo be scheduled by the registrar\t40%\nfinal to pass the course)')).toEqual(['Homework 30', 'Midterm 30', 'Final Exam 40']);
  });
});

describe('more table layouts', () => {
  it('bare numbers closed by "TOTAL 100%" (Carleton)', () => {
    expect(best('Grading Scheme\n4 Assignments\t35\nMidterm Exam\t25\nParticipation Activities\t10\nFinal Exam\t30\nTOTAL\t100%')).toEqual(['Assignments 35', 'Midterm Exam 25', 'Participation Activities 10', 'Final Exam 30']);
  });
  it('"Each" and "Weight" columns, centred in tall rows (Carleton)', () => {
    expect(best('Component\tEach\tWeight\tDetails\nAssignments\tBiweekly; Grade Computed from Best 5 of 6\n8 %\t40 %\n(6)\tRefer to the Calendar\nTutorials\tWeekly\n1%\t10 %\n(10)\tRefer to the Calendar\nMidterm 1 of 2\t15 %\tAvailable February 5 and February 6 on Brightspace\n30%\nMidterm 2 of 2\t15 %\tAvailable March 19 and March 20 on Brightspace\nFinal Exam\t20%\t20%\tTo Be Determined')).toEqual([
      'Assignments 40 d1', 'Tutorials 10', 'Midterm 1 of 2 15', 'Midterm 2 of 2 15', 'Final Exam 20',
    ]);
  });
  it('names with codes that look like letter grades (Calgary)', () => {
    expect(best('Component\tWeight Due Date\nMini 1Aa\t0.5%\tMay 09 2025\nFull A1\t8%\tMay 23 2025\nMidterm exam\t25%\tin-person\nMini A3a\t0.5%\tJun 04 2025\nFull A2\t26%\tJun 16 2025\nFinal Exam\t40%\tin person')).toEqual([
      'Mini 1Aa 0.5', 'Full A1 8', 'Midterm exam 25', 'Mini A3a 0.5', 'Full A2 26', 'Final Exam 40',
    ]);
  });
  it('components made of parts: the parts are the categories (UVic)', () => {
    expect(best('Lecture Component (60%)\nLecture Test 1\t12%\nLecture Test 2\t15%\nLecture Final Exam\t33%\nLaboratory Component (40%)\nIntegrity Matters!\t4%\nAchieve Practice\t4%\nLibrary Tour\t4%\nField Notes\t4%\nChart Analysis\t4%\nPost-Labs\t8%\nLab Exam\t12%')).toEqual(['Lecture Test 1 12', 'Lecture Test 2 15', 'Lecture Final Exam 33', 'Integrity Matters! 4', 'Achieve Practice 4', 'Library Tour 4', 'Field Notes 4', 'Chart Analysis 4', 'Post-Labs 8', 'Lab Exam 12']);
  });
  it('a total with its breakdown on the line under the name (McMaster)', () => {
    const r = parseSyllabus('Weekly quizzes (best 5 quizzes): [Additional submitted\n10% (2% for each quiz)\nquizzes will serve for bonus]\nMidterm Exam\t30%\nAssignment\t20% (10% for each phase)\nFinal Exam\t40%');
    expect(show(r.best?.categories)).toEqual(['Weekly quizzes 10', 'Midterm Exam 30', 'Assignment 20', 'Final Exam 40']);
    expect(r.warnings.join(' ')).toMatch(/best 5/);
  });
  it('"each" in one cell, the total in the next (Carleton)', () => {
    expect(best('Assignments\tBest 5 of 6\t4% each\t20%\tDue Bi-weekly\nQuizzes\tBest 8 of 9\t5% each\t40%\tWeekly\nMidterm tests\t2\t10% each\t20%\t2025-10-10\nFinal Exam\t1\t20%\tTBA')).toEqual(['Assignments 20 d1', 'Quizzes 40 d1', 'Midterm tests 20', 'Final Exam 20']);
  });
  it('"no double-pass rule" beside the final (Carleton)', () => {
    expect(best('Assignments\t70%\nFinal Exam\tno double-pass rule\t30%')).toEqual(['Assignments 70', 'Final Exam 30']);
  });
  it('warns about a drop rule that depends on how many are given (UVic)', () => {
    const r = parseSyllabus('Exercises (40%)\nIf 10 exercises are given, the lowest score is dropped.\nMidterm (20%)\nFinal exam (40%)');
    expect(show(r.best?.categories)).toEqual(['Exercises 40', 'Midterm 20', 'Final exam 40']);
    expect(r.warnings.join(' ')).toMatch(/Exercises.*may drop/);
  });
  it('warns when it has to work out how many items there are', () => {
    const r = parseSyllabus('Midterm tests (15% each)\nAssignments 20%\nFinal exam 50%');
    expect(show(r.best?.categories)).toEqual(['Midterm tests 30', 'Assignments 20', 'Final exam 50']);
    expect(r.warnings.join(' ')).toMatch(/Midterm tests.*15% each.*2/);
  });
  it('a name wrapped around its weight, under full rows (Calgary)', () => {
    expect(best('Midterm\t60%\tOct 28\nAssignment 4\t10%\tDec 06 2024\nRegistrar Scheduled\tWill be available when the schedule is\tWill be available\n30%\tin person\nFinal Exam\treleased by the Registrar\treleased by the Registrar')).toEqual(['Midterm 60', 'Assignment 4 10', 'Registrar Scheduled Final Exam 30']);
  });
  it('a long name with no familiar word (McMaster)', () => {
    expect(best('Component\tWeight\nDemo in mid October\t45%\nWeekly reports\t25%\nFaculty wide expo at the end of the winter semester\t30%')).toEqual(['Demo 45', 'Weekly reports 25', 'Faculty wide expo 30']);
  });
  it('"the average marks of the assignments" (McMaster)', () => {
    expect(best('1. Five assignments will be provided. The average marks\nof the assignments will count as 10% of the overall score.\n2. Midterm 1 will cover 9 lectures and count as 40% of overall score.\n3. Final exam will cover everything and count as 50% of overall score.')).toEqual(['Assignments 10', 'Midterm 1 40', 'Final exam 50']);
  });
  it('one long sentence over several lines (UVic)', () => {
    expect(best('The course grade is determined as follows: the better of your two midterms is worth 25%, the worse of\nyour two midterms is worth 15%, weekly labs together are worth 15% (lowest 2 lab scores dropped), and\nthe final exam is worth 45%. The midterms are not cumulative.\nYour lab grades are equally weighted (lowest 2 scores dropped).')).toEqual([
      'Better of two midterms 25', 'Worse of two midterms 15', 'Weekly labs together 15 d2', 'Final exam 45',
    ]);
  });
});

it('"per eClass" is a place, not "per item" (Alberta)', () => {
  expect(best('Assignments (8, top 7 counted)\t30%\tper eClass\nMidterm Exams (2, 15% each)\t30%\tper eClass\nFinal Exam\t40%\tper eClass')).toEqual(['Assignments 30 d1', 'Midterm Exams 30', 'Final Exam 40']);
});

it('a list of things inside one name (UVic)', () => {
  expect(best('Reading, Researching, and Referencing Assignment\t12%\nMidterm\t38%\nFinal\t50%')).toEqual(['Reading, Researching, and Referencing Assignment 12', 'Midterm 38', 'Final 50']);
});

describe('more ways to say "drop the lowest"', () => {
  it.each([
    ['Assignments (8, top 7 counted) 30%', 1],
    ['30% (take 3 higher marks of 4 quizzes)', 1],
    ['The assignment with the lowest percentage grade (except for disciplinary reasons) will not be considered when calculating the grade.', 1],
    ['Quizzes, best 10/11, 10%', 1],
    ['(lowest 2 lab scores dropped)', 2],
    ['Your lowest two grades in each category will not be counted.', 2],
    ['Your lowest 20% of in-class quizzes will be dropped.', 0],
  ])('%s', (text, drop) => {
    expect(readDropLowest(text)).toBe(drop);
  });
});

describe('PDF text', () => {
  const item = (str: string, x: number, width: number, y = 100) => ({ str, transform: [12, 0, 0, 12, x, y], width, height: str.trim() ? 12 : 0 });
  it('joins letters a PDF placed one by one (Carleton)', () => {
    expect(linesFromItems([item('Q', 100, 9), item('uizzes', 109, 30), item(' ', 139, 3), item('1', 142, 6), item('6', 148, 6), item('%', 154, 10)])).toEqual(['Quizzes 16%']);
  });
  it('keeps text drawn over another column apart (SFU)', () => {
    const [line] = linesFromItems([item('Grading:', 60, 50), item('Topic', 150, 60), item('40% Quizzes, 60% Final', 170, 130), item('Topic', 290, 60)]);
    expect(line).toBe('Grading:\tTopic\t40% Quizzes, 60% Final\tTopic');
    expect(best(line!)).toEqual(['Quizzes 40', 'Final 60']);
  });
  it('marks a column gap with a tab', () => {
    expect(linesFromItems([item('Midterm', 60, 40), item('Exam', 103, 30), item(' ', 133, 80), item('25%', 213, 20)])).toEqual(['Midterm Exam\t25%']);
  });
});
