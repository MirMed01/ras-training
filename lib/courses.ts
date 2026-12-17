// Курсы платформы. Один сайт обслуживает несколько тренингов: курс определяется
// модулем группы участника. Номера модулей сквозные по всей платформе (РАС: 1–2, СДВГ: 3–4),
// поэтому старые данные РАС не меняются, а у каждого курса свои тесты, интерактив и материалы.

export type CourseId = 'ras' | 'adhd';

export type Speaker = { name: string; role: string; photo: string; part: string };

export type Course = {
  id: CourseId;
  title: string;      // полное название тренинга
  short: string;      // короткое имя в шапке сайта
  lead: string;       // подзаголовок на главной
  city: string;
  organizer: string;
  logo: string;
  speakers: Speaker[];
  coordinator: string; // пусто, если организатор не назначен
  modules: number[];   // сквозные номера модулей курса по порядку
  certPrefix: string;
  codeHint: string;    // пример кода группы
  feedback: string[];  // пункты анкеты обратной связи
  branchModules: number[]; // модули, где есть кейсы с развилками (lib/branch.ts)
};

// Подпись для модуля без утверждённой даты. Дату задают в кабинете тренера
// («Курсы и даты»), и она подставляется на главной, во входе и в сертификате.
export const TBA = 'Дата будет объявлена';

export const COURSES: Record<CourseId, Course> = {
  ras: {
    id: 'ras',
    title: 'Эксперт по диагностике РАС',
    short: 'РАС',
    lead: 'Двухмодульный тренинг для врачей, психологов и педагогов: критерии DSM-5-TR и МКБ-11, инструменты оценки и разбор клинических случаев.',
    city: 'Душанбе',
    organizer: 'INSIGHT',
    logo: '/logo-academy.png',
    speakers: [
      { name: 'Мирсафо Миршарофов', role: 'Врач-психиатр', photo: '/speaker-mirsharofov.jpg', part: 'Блоки 1 и 3: история понятия, инструменты оценки, дифференциальная диагностика' },
      { name: 'Мадина Атласова', role: 'Врач-психиатр', photo: '/speaker-atlasova.jpg', part: 'Блок 2: критерии DSM-5-TR и МКБ-11, уровни поддержки, маскинг' },
    ],
    coordinator: 'Охунова Фарангис',
    modules: [1, 2],
    certPrefix: 'RAS',
    codeHint: 'RAS1',
    feedback: [
      'Материал полезен для моей работы',
      'Интерактивные задания помогли разобраться',
      'Темп и сложность подходящие',
      'Блок Мирсафо Миршарофова',
      'Блок Мадины Атласовой',
    ],
    branchModules: [2],
  },
  adhd: {
    id: 'adhd',
    title: 'Эксперт по СДВГ',
    short: 'СДВГ',
    lead: 'Двухмодульный тренинг: диагностика СДВГ у детей, подростков и взрослых для смешанной аудитории и ведение пациента для врачей. Критерии DSM-5-TR и МКБ-11, шкалы, дифференциальная диагностика, фармакотерапия, сложные клинические случаи.',
    city: 'Душанбе',
    organizer: 'INSIGHT',
    logo: '/logo-academy.png',
    speakers: [
      { name: 'Мирсафо Миршарофов', role: 'Врач-психиатр', photo: '/speaker-mirsharofov.jpg', part: 'Все блоки обоих модулей: критерии, шкалы, дифференциальная диагностика, ведение и фармакотерапия' },
    ],
    coordinator: '',
    modules: [3, 4],
    certPrefix: 'ADHD',
    codeHint: 'ADHD1',
    feedback: [
      'Материал полезен для моей работы',
      'Интерактивные задания помогли разобраться',
      'Темп и сложность подходящие',
      'Практикумы: шкалы, кейсы, ролевая игра',
      'Работа спикера (Мирсафо Миршарофов)',
    ],
    branchModules: [],
  },
};

export const COURSE_LIST: Course[] = Object.values(COURSES);
export const ALL_MODULES: number[] = COURSE_LIST.flatMap((c) => c.modules);

export function courseOf(module: number | null | undefined): Course {
  return COURSE_LIST.find((c) => c.modules.includes(Number(module))) ?? COURSES.ras;
}

export function isCourseId(v: unknown): v is CourseId {
  return typeof v === 'string' && v in COURSES;
}

// Номер модуля внутри курса: сквозной модуль 3 = «Модуль 1» курса СДВГ.
export function localModule(module: number): number {
  return courseOf(module).modules.indexOf(module) + 1;
}

// Подпись модуля для тренера: «СДВГ · модуль 1».
export function moduleLabel(module: number): string {
  return `${courseOf(module).short} · модуль ${localModule(module)}`;
}

// Номер модуля из формы: только существующие модули, иначе 1.
export function parseModule(v: unknown): number {
  const n = Number(v);
  return ALL_MODULES.includes(n) ? n : 1;
}

export function hasBranch(module: number): boolean {
  return courseOf(module).branchModules.includes(module);
}

// Модули того же курса, что и данный, не позже его (для раздела «Материалы»).
export function courseModulesUpTo(module: number): number[] {
  const c = courseOf(module);
  return c.modules.slice(0, c.modules.indexOf(module) + 1);
}
