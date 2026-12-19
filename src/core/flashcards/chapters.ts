export type Subject = 'Physics' | 'Chemistry' | 'Maths';

export interface ChapterEntry {
  number: number;
  name: string;
  section: string;
  subject: Subject;
}

export const SUBJECTS: readonly Subject[] = ['Physics', 'Chemistry', 'Maths'] as const;

export const CHAPTERS_BY_SUBJECT: Record<Subject, readonly ChapterEntry[]> = {
  Chemistry: [
    // Physical Chemistry
    { number: 1, name: 'Some Basic Concepts of Chemistry', section: 'Physical Chemistry', subject: 'Chemistry' },
    { number: 2, name: 'Structure of Atom', section: 'Physical Chemistry', subject: 'Chemistry' },
    { number: 3, name: 'Thermodynamics', section: 'Physical Chemistry', subject: 'Chemistry' },
    { number: 4, name: 'Chemical Equilibrium', section: 'Physical Chemistry', subject: 'Chemistry' },
    { number: 5, name: 'Ionic Equilibrium', section: 'Physical Chemistry', subject: 'Chemistry' },
    { number: 6, name: 'Redox Reactions', section: 'Physical Chemistry', subject: 'Chemistry' },
    { number: 7, name: 'Solutions', section: 'Physical Chemistry', subject: 'Chemistry' },
    { number: 8, name: 'Electrochemistry', section: 'Physical Chemistry', subject: 'Chemistry' },
    { number: 9, name: 'Chemical Kinetics', section: 'Physical Chemistry', subject: 'Chemistry' },
    { number: 10, name: 'States of Matter', section: 'Physical Chemistry', subject: 'Chemistry' },
    { number: 11, name: 'Solid State', section: 'Physical Chemistry', subject: 'Chemistry' },
    { number: 12, name: 'Surface Chemistry', section: 'Physical Chemistry', subject: 'Chemistry' },
    // Inorganic Chemistry
    { number: 13, name: 'Classification of Elements and Periodicity', section: 'Inorganic Chemistry', subject: 'Chemistry' },
    { number: 14, name: 'Chemical Bonding', section: 'Inorganic Chemistry', subject: 'Chemistry' },
    { number: 15, name: 'p-Block (Groups 13 and 14)', section: 'Inorganic Chemistry', subject: 'Chemistry' },
    { number: 16, name: 'p-Block (Groups 15 to 18)', section: 'Inorganic Chemistry', subject: 'Chemistry' },
    { number: 17, name: 'd- and f-Block Elements', section: 'Inorganic Chemistry', subject: 'Chemistry' },
    { number: 18, name: 'Coordination Compounds', section: 'Inorganic Chemistry', subject: 'Chemistry' },
    { number: 19, name: 'Practical Chemistry', section: 'Inorganic Chemistry', subject: 'Chemistry' },
    { number: 20, name: 'Hydrogen', section: 'Inorganic Chemistry', subject: 'Chemistry' },
    { number: 21, name: 's-Block Elements', section: 'Inorganic Chemistry', subject: 'Chemistry' },
    { number: 22, name: 'Metallurgy', section: 'Inorganic Chemistry', subject: 'Chemistry' },
    // Organic Chemistry
    { number: 23, name: 'General Organic Chemistry', section: 'Organic Chemistry', subject: 'Chemistry' },
    { number: 24, name: 'Isomerism', section: 'Organic Chemistry', subject: 'Chemistry' },
    { number: 25, name: 'Hydrocarbons', section: 'Organic Chemistry', subject: 'Chemistry' },
    { number: 26, name: 'Haloalkanes and Haloarenes', section: 'Organic Chemistry', subject: 'Chemistry' },
    { number: 27, name: 'Alcohols, Phenols and Ethers', section: 'Organic Chemistry', subject: 'Chemistry' },
    { number: 28, name: 'Aldehydes and Ketones', section: 'Organic Chemistry', subject: 'Chemistry' },
    { number: 29, name: 'Carboxylic Acids and Derivatives', section: 'Organic Chemistry', subject: 'Chemistry' },
    { number: 30, name: 'Amines', section: 'Organic Chemistry', subject: 'Chemistry' },
    { number: 31, name: 'Biomolecules', section: 'Organic Chemistry', subject: 'Chemistry' },
    { number: 32, name: 'Practical Organic Chemistry', section: 'Organic Chemistry', subject: 'Chemistry' },
    { number: 33, name: 'Chemistry in Everyday Life', section: 'Organic Chemistry', subject: 'Chemistry' },
    { number: 34, name: 'Polymers', section: 'Organic Chemistry', subject: 'Chemistry' },
    { number: 35, name: 'Environmental Chemistry', section: 'Organic Chemistry', subject: 'Chemistry' },
  ],
  Physics: [
    // Mechanics
    { number: 1, name: 'Mathematical Tools', section: 'Mechanics', subject: 'Physics' },
    { number: 2, name: 'Units, Dimensions and Measurement', section: 'Mechanics', subject: 'Physics' },
    { number: 3, name: 'Motion in One Dimension', section: 'Mechanics', subject: 'Physics' },
    { number: 4, name: 'Motion in Two Dimensions', section: 'Mechanics', subject: 'Physics' },
    { number: 5, name: 'Laws of Motion', section: 'Mechanics', subject: 'Physics' },
    { number: 6, name: 'Circular Motion', section: 'Mechanics', subject: 'Physics' },
    { number: 7, name: 'Work, Energy and Power', section: 'Mechanics', subject: 'Physics' },
    { number: 8, name: 'Centre of Mass, Momentum and Collision', section: 'Mechanics', subject: 'Physics' },
    { number: 9, name: 'Rotational Motion', section: 'Mechanics', subject: 'Physics' },
    { number: 10, name: 'Gravitation', section: 'Mechanics', subject: 'Physics' },
    { number: 11, name: 'Experimental Physics', section: 'Mechanics', subject: 'Physics' },
    // Properties of Matter
    { number: 12, name: 'Mechanical Properties of Solids', section: 'Properties of Matter', subject: 'Physics' },
    { number: 13, name: 'Mechanical Properties of Fluids', section: 'Properties of Matter', subject: 'Physics' },
    // Heat and Thermodynamics
    { number: 14, name: 'Thermal Properties of Matter', section: 'Heat and Thermodynamics', subject: 'Physics' },
    { number: 15, name: 'Thermodynamics', section: 'Heat and Thermodynamics', subject: 'Physics' },
    { number: 16, name: 'Kinetic Theory of Gases', section: 'Heat and Thermodynamics', subject: 'Physics' },
    // Waves and Oscillations
    { number: 17, name: 'Oscillations', section: 'Waves and Oscillations', subject: 'Physics' },
    { number: 18, name: 'Waves and Sound', section: 'Waves and Oscillations', subject: 'Physics' },
    // Electromagnetism
    { number: 19, name: 'Electrostatics', section: 'Electromagnetism', subject: 'Physics' },
    { number: 20, name: 'Capacitance', section: 'Electromagnetism', subject: 'Physics' },
    { number: 21, name: 'Current Electricity', section: 'Electromagnetism', subject: 'Physics' },
    { number: 22, name: 'Magnetic Effects of Current', section: 'Electromagnetism', subject: 'Physics' },
    { number: 23, name: 'Magnetic Properties of Matter', section: 'Electromagnetism', subject: 'Physics' },
    { number: 24, name: 'Electromagnetic Induction', section: 'Electromagnetism', subject: 'Physics' },
    { number: 25, name: 'Alternating Current', section: 'Electromagnetism', subject: 'Physics' },
    { number: 26, name: 'Electromagnetic Waves', section: 'Electromagnetism', subject: 'Physics' },
    // Optics
    { number: 27, name: 'Ray Optics', section: 'Optics', subject: 'Physics' },
    { number: 28, name: 'Wave Optics', section: 'Optics', subject: 'Physics' },
    // Modern Physics
    { number: 29, name: 'Dual Nature of Radiation and Matter', section: 'Modern Physics', subject: 'Physics' },
    { number: 30, name: 'Atoms', section: 'Modern Physics', subject: 'Physics' },
    { number: 31, name: 'Nuclei', section: 'Modern Physics', subject: 'Physics' },
    { number: 32, name: 'Semiconductor Electronics', section: 'Modern Physics', subject: 'Physics' },
  ],
  Maths: [
    // Algebra
    { number: 1, name: 'Sets and Relations', section: 'Algebra', subject: 'Maths' },
    { number: 2, name: 'Complex Numbers', section: 'Algebra', subject: 'Maths' },
    { number: 3, name: 'Quadratic Equations', section: 'Algebra', subject: 'Maths' },
    { number: 4, name: 'Matrices', section: 'Algebra', subject: 'Maths' },
    { number: 5, name: 'Determinants', section: 'Algebra', subject: 'Maths' },
    { number: 6, name: 'Permutations and Combinations', section: 'Algebra', subject: 'Maths' },
    { number: 7, name: 'Binomial Theorem', section: 'Algebra', subject: 'Maths' },
    { number: 8, name: 'Sequences and Series', section: 'Algebra', subject: 'Maths' },
    { number: 9, name: 'Statistics', section: 'Algebra', subject: 'Maths' },
    { number: 10, name: 'Probability', section: 'Algebra', subject: 'Maths' },
    { number: 11, name: 'Exponential and Logarithmic Series, Mathematical Induction', section: 'Algebra', subject: 'Maths' },
    // Trigonometry
    { number: 12, name: 'Trigonometric Ratios and Identities', section: 'Trigonometry', subject: 'Maths' },
    { number: 13, name: 'Trigonometric Equations', section: 'Trigonometry', subject: 'Maths' },
    { number: 14, name: 'Inverse Trigonometric Functions', section: 'Trigonometry', subject: 'Maths' },
    { number: 15, name: 'Heights & Distances', section: 'Trigonometry', subject: 'Maths' },
    { number: 16, name: 'Properties and Solution of Triangle', section: 'Trigonometry', subject: 'Maths' },
    // Coordinate Geometry
    { number: 17, name: 'Straight Lines', section: 'Coordinate Geometry', subject: 'Maths' },
    { number: 18, name: 'Circle', section: 'Coordinate Geometry', subject: 'Maths' },
    { number: 19, name: 'Parabola', section: 'Coordinate Geometry', subject: 'Maths' },
    { number: 20, name: 'Ellipse', section: 'Coordinate Geometry', subject: 'Maths' },
    { number: 21, name: 'Hyperbola', section: 'Coordinate Geometry', subject: 'Maths' },
    // Calculus
    { number: 22, name: 'Functions', section: 'Calculus', subject: 'Maths' },
    { number: 23, name: 'Limits', section: 'Calculus', subject: 'Maths' },
    { number: 24, name: 'Continuity and Differentiability', section: 'Calculus', subject: 'Maths' },
    { number: 25, name: 'Differentiation', section: 'Calculus', subject: 'Maths' },
    { number: 26, name: 'Application of Derivatives', section: 'Calculus', subject: 'Maths' },
    { number: 27, name: 'Indefinite Integration', section: 'Calculus', subject: 'Maths' },
    { number: 28, name: 'Definite Integration', section: 'Calculus', subject: 'Maths' },
    { number: 29, name: 'Area Under Curves', section: 'Calculus', subject: 'Maths' },
    { number: 30, name: 'Differential Equations', section: 'Calculus', subject: 'Maths' },
    // Vectors and 3D Geometry
    { number: 31, name: 'Vector Algebra', section: 'Vectors and 3D Geometry', subject: 'Maths' },
    { number: 32, name: 'Three Dimensional Geometry', section: 'Vectors and 3D Geometry', subject: 'Maths' },
  ],
};

export function searchChapters(subject: Subject, query: string): ChapterEntry[] {
  const list = CHAPTERS_BY_SUBJECT[subject];
  const q = query.trim().toLowerCase();
  if (!q) return [...list];

  return list.filter(
    (ch) =>
      ch.name.toLowerCase().includes(q) ||
      ch.section.toLowerCase().includes(q) ||
      String(ch.number).padStart(2, '0').includes(q)
  );
}

export function findChapter(subject: Subject, chapterName: string): ChapterEntry | undefined {
  return CHAPTERS_BY_SUBJECT[subject].find((c) => c.name === chapterName);
}
