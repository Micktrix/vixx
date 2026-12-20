export const TEORI = "/platform/teori";
export const topicHref = (id: string) => `${TEORI}/emne/${id}`;
export const TEORI_UNDERVISNING = `${TEORI}/undervisning`;
export const lessonHref = (topicId: string) => `${TEORI_UNDERVISNING}/${topicId}`;
export const STUDENT_TEORI = "/elev/teori";
export const studentLessonHref = (topicId: string) => `${STUDENT_TEORI}/lektion/${topicId}`;
export const STAFF_TEORI = "/undervisning/teori";
export const showLessonHref = (topicId: string, category: string) => `/teori/vis/${topicId}?kategori=${category}`;
