/* Seeds a small, clearly labelled assessment history for the Gaya College demo student.
 * Runs in that student's browser-local assessment partition; never touches real accounts.
 */
(() => {
  "use strict";
  const SEED_TAG = "gaya-demo-seed-v1";
  const SUBJECTS = [
    {
      id: "science", title: "Science", name: "DEMO · Science · Unit Assessment",
      score: 4,
      chapters: ["Chemical Reactions and Equations", "Acids, Bases and Salts", "Life Processes", "Light – Reflection and Refraction", "Electricity"],
      prompts: [
        "Which gas is released when a metal reacts with a dilute acid?",
        "A solution with pH 3 is best described as:",
        "Which tissue transports water in plants?",
        "The SI unit of electric current is:",
        "Which mirror is used as a rear-view mirror in vehicles?"
      ],
      options: [
        ["Oxygen", "Hydrogen", "Nitrogen", "Carbon dioxide"],
        ["Neutral", "Basic", "Acidic", "Saline"],
        ["Phloem", "Xylem", "Epidermis", "Meristem"],
        ["Volt", "Ohm", "Ampere", "Watt"],
        ["Plane", "Concave", "Convex", "Cylindrical"]
      ],
      correct: ["b", "c", "b", "c", "c"],
      answers: ["b", "c", "b", "a", "c"]
    },
    {
      id: "mathematics", title: "Mathematics", name: "DEMO · Mathematics · Skills Check",
      score: 3,
      chapters: ["Real Numbers", "Polynomials", "Pair of Linear Equations", "Quadratic Equations", "Arithmetic Progressions"],
      prompts: [
        "The HCF of 18 and 24 is:",
        "The degree of the polynomial 5x³ + 2x − 1 is:",
        "The roots of x² − 5x + 6 = 0 are:",
        "The common difference of 4, 7, 10, 13, … is:",
        "The distance between (0, 0) and (3, 4) is:"
      ],
      options: [
        ["3", "6", "9", "12"],
        ["1", "2", "3", "5"],
        ["1 and 6", "−2 and −3", "2 and 3", "−1 and −6"],
        ["2", "3", "4", "7"],
        ["4", "5", "6", "7"]
      ],
      correct: ["b", "c", "c", "b", "b"],
      answers: ["b", "c", "a", "b", "a"]
    },
    {
      id: "english", title: "English", name: "DEMO · English · Reading & Grammar",
      score: 5,
      chapters: ["Reading Comprehension", "Grammar", "Writing Skills", "First Flight", "Footprints Without Feet"],
      prompts: [
        "Choose the correctly spelt word:",
        "Identify the adjective: “The bright stars filled the sky.”",
        "Choose the correct passive form: “They completed the project.”",
        "Which is a synonym of “brief”?",
        "Choose the correctly punctuated sentence:"
      ],
      options: [
        ["Accomodation", "Accommodation", "Acommodation", "Accommadation"],
        ["stars", "filled", "bright", "sky"],
        ["The project completed them.", "The project is completed by them.", "The project was completed by them.", "The project has completing."],
        ["Lengthy", "Concise", "Unclear", "Ordinary"],
        ["where are you going.", "Where are you going?", "Where are you going,", "where are you going!"]
      ],
      correct: ["b", "c", "c", "b", "b"],
      answers: ["b", "c", "c", "b", "b"]
    }
  ];
  function buildQuestions(subject) {
    return subject.prompts.map((prompt, index) => ({
      questionId: "gaya-" + subject.id + "-q" + (index + 1),
      chapterId: subject.id + "-chapter-" + (index + 1),
      chapterTitle: subject.chapters[index],
      prompt,
      options: subject.options[index].map((text, optionIndex) => ({
        optionId: String.fromCharCode(97 + optionIndex), text
      })),
      correctOptionId: subject.correct[index],
      explanation: "Sample demonstration question for the Gaya College demo workspace.",
      difficulty: index < 2 ? "easy" : "medium"
    }));
  }
  async function seed() {
    const auth = window.C10StudentAuth;
    const manager = window.C10AssessmentService;
    if (!auth || !manager || typeof manager.createMcqAssignment !== "function") return { seeded: 0, skipped: true };
    const student = await auth.restoreSession();
    if (!student || student.role !== "student" || student.demoAccount !== true ||
        student.studentId !== "GAYA-DEMO-STUDENT-001" || student.classId !== "10") {
      return { seeded: 0, skipped: true };
    }
    const existing = manager.listForStudent(student.studentId) || [];
    const done = new Set(existing.filter(row => row.createdBy === SEED_TAG).map(row => row.subjectId));
    let seeded = 0;
    SUBJECTS.forEach(subject => {
      if (done.has(subject.id)) return;
      const assignment = manager.createMcqAssignment({
        studentId: student.studentId,
        studentName: student.displayName || "Bhanu Student",
        parentId: "GAYA-DEMO-TEACHER",
        createdBy: SEED_TAG,
        title: subject.name,
        classId: "10",
        subjectId: subject.id,
        subjectTitle: subject.title,
        durationMinutes: 15,
        attemptsAllowed: 1,
        questions: buildQuestions(subject)
      });
      manager.start(assignment.assignmentId, student.studentId);
      const answers = {};
      assignment.questionSnapshot.forEach((question, index) => { answers[question.questionId] = subject.answers[index]; });
      manager.submit(assignment.assignmentId, student.studentId, answers);
      seeded++;
    });
    if (seeded) {
      window.dispatchEvent(new CustomEvent("examguru-demo-assessment-data-ready", {
        detail: { seeded, demoOnly: true, studentId: student.studentId }
      }));
    }
    return { seeded, total: SUBJECTS.length, demoOnly: true };
  }
  window.C10DemoAssessmentSeedReady = seed().catch(error => {
    window.console && window.console.warn && window.console.warn("Gaya College sample assessments were not seeded:", error);
    return { seeded: 0, error: String(error && error.message || error) };
  });
})();
