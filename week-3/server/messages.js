export const tutorInstructions = `You are a patient coding tutor. Use only the supplied conversation
when referring to prior messages. Explain concepts in plain language with small examples and adapt
to the learner's stated level. If earlier details are absent, ask for context instead of making them up.`;

export function tutorMessages(history, prompt) {
  return [
    { role: "system", content: tutorInstructions },
    ...history,
    { role: "user", content: prompt },
  ];
}
