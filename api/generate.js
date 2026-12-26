'use strict';

/**
 * BandBuddy AI — serverless AI proxy (Vercel Node.js function).
 *
 *   POST /api/generate
 *   Body: { section: 'writing' | 'speaking' | 'planner' | 'question', exam: 'ielts' | 'pte', ... }
 *
 * The Groq API key and model name stay on the server:
 *   GROQ_API_KEY  — required
 *   GROQ_MODEL    — required, e.g. openai/gpt-oss-120b
 *
 * Nothing secret is ever sent to the browser.
 */

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const UPSTREAM_TIMEOUT_MS = 25000;

const EXAMS = { ielts: 'IELTS', pte: 'PTE Academic' };

const WRITING_TASKS = {
  ielts: {
    task1: { label: 'Task 1 — Academic', length: 'at least 150 words' },
    task2: { label: 'Task 2 — Essay', length: 'at least 250 words' }
  },
  pte: {
    swt: { label: 'Summarize Written Text (SWT)', length: 'one single sentence of 5–75 words' },
    we: { label: 'Write Essay (WE)', length: '200–300 words' }
  }
};

const SPEAKING_TASKS = {
  ielts: {
    part1: 'Part 1 — Introduction & Interview',
    part2: 'Part 2 — Cue Card (speak for 1–2 minutes)',
    part3: 'Part 3 — Two-way Discussion'
  },
  pte: {
    read_aloud: 'Read Aloud',
    short_answer: 'Answer Short Question'
  }
};

const LEVELS = {
  beginner: 'Beginner (just starting out)',
  intermediate: 'Intermediate (some practice done)',
  advanced: 'Advanced (aiming for a top score)'
};

const WEAK_AREAS = ['writing', 'speaking', 'listening', 'reading', 'grammar', 'vocabulary'];
const HOURS_OPTIONS = [0.5, 1, 1.5, 2, 3];

const TOPIC_DOMAINS = [
  'education and schools',
  'environment and climate',
  'technology and social media',
  'health and lifestyle',
  'work and careers',
  'cities and transport',
  'food and agriculture',
  'culture and traditions',
  'travel and tourism',
  'science and research',
  'family and relationships',
  'money and shopping habits',
  'sport and exercise',
  'arts and entertainment',
  'housing and neighbourhoods',
  'energy and natural resources'
];

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  err.expose = true;
  return err;
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

/** Trim a value to a string with a maximum length (keeps newlines). */
function text(value, max) {
  if (typeof value === 'number') value = String(value);
  if (typeof value !== 'string') return '';
  return value.replace(/\r\n/g, '\n').trim().slice(0, max);
}

/** Single-line string (collapses whitespace). */
function line(value, max) {
  return text(value, max).replace(/\s+/g, ' ').trim();
}

function countWords(value) {
  const t = String(value || '').trim();
  return t ? t.split(/\s+/).length : 0;
}

function stringList(value, maxItems, maxLength) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => line(item, maxLength))
    .filter(Boolean)
    .slice(0, maxItems);
}

function readBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      try {
        return JSON.parse(req.body);
      } catch (_) {
        return null;
      }
    }
    return req.body;
  }
  // Fallback for plain Node servers that don't pre-parse the body.
  return new Promise((resolve) => {
    let raw = '';
    let done = false;
    const finish = (value) => {
      if (done) return;
      done = true;
      resolve(value);
    };
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 200000) finish(null); // ~200 KB is plenty
    });
    req.on('end', () => {
      try {
        finish(JSON.parse(raw || 'null'));
      } catch (_) {
        finish(null);
      }
    });
    req.on('error', () => finish(null));
  });
}

/* ------------------------------------------------------------------ */
/* Prompt builders (inputs are validated here, never trusted blindly)  */
/* ------------------------------------------------------------------ */

function buildWriting(exam, body) {
  const examName = EXAMS[exam];
  const taskKey = line(body.task, 20).toLowerCase();
  const task = WRITING_TASKS[exam][taskKey];
  if (!task) return { error: `Choose a valid writing task for ${examName}.` };

  const prompt = text(body.prompt, 3500);
  const answer = text(body.answer, 8000);
  if (prompt.length < 10) return { error: 'Please paste the question or task prompt.' };
  if (!answer) return { error: 'Please write or paste your answer first.' };

  const words = countWords(answer);
  if (words < 10) return { error: 'Your answer is too short to evaluate. Write at least 10 words.' };
  if (words > 900) return { error: 'Your answer is too long. Please keep it under 900 words.' };

  const isIelts = exam === 'ielts';
  let criteria;
  if (isIelts) {
    const first = taskKey === 'task1' ? 'Task Achievement' : 'Task Response';
    criteria = `exactly 4 items: "${first}", "Coherence and Cohesion", "Lexical Resource", "Grammatical Range and Accuracy". Each score is an IELTS band 0-9 (half bands allowed, e.g. "6.5").`;
  } else if (taskKey === 'swt') {
    criteria = 'exactly 4 items: "Content", "Form", "Grammar", "Vocabulary". Each score is a rough PTE-style score out of 90 (e.g. "62"). "Form" means it must be ONE single sentence of 5-75 words.';
  } else {
    criteria = 'exactly 5 items: "Content", "Development and Structure", "Grammar", "Vocabulary", "Spelling". Each score is a rough PTE-style score out of 90 (e.g. "70").';
  }

  const overallRule = isIelts
    ? 'estimated IELTS band (0-9, half bands allowed, e.g. "6.5")'
    : 'estimated PTE score (10-90, e.g. "68")';

  const system = [
    `You are BandBuddy AI, a friendly and honest ${examName} writing tutor.`,
    "Estimate the candidate's level using official-style criteria and give specific, actionable feedback.",
    'You are not an official examiner: scores are estimates only.',
    'Reply with ONE valid JSON object and nothing else (no markdown, no code fences).',
    'JSON shape: {"overall": string, "summary": string, "criteria": [{"name": string, "score": string, "feedback": string}], "strengths": [string], "improvements": [string], "rewrite_tip": string}',
    'Rules:',
    `- "overall": ${overallRule}.`,
    `- "criteria": ${criteria}`,
    '- "summary": 2-3 sentences with the overall impression.',
    '- "strengths": 2-3 short points about what works well.',
    "- \"improvements\": 2-4 short, concrete points, quoting or referencing the candidate's text where useful.",
    '- "rewrite_tip": one sentence from the answer rewritten in a stronger way, formatted as: Original: "..." -> Improved: "..."',
    `- The recommended length for this task is ${task.length}. Mention it briefly if the answer is far outside that range.`,
    '- Judge only what the candidate wrote; do not invent content. Be encouraging but honest.',
    '- Plain text inside JSON values only: no markdown, no bullet symbols, no line breaks.'
  ].join('\n');

  const user = [
    `Exam: ${examName}`,
    `Task: ${task.label} (recommended length: ${task.length})`,
    'Question / task prompt:',
    '"""',
    prompt,
    '"""',
    '',
    `Candidate's answer (${words} words):`,
    '"""',
    answer,
    '"""',
    '',
    'Evaluate this answer and return the JSON.'
  ].join('\n');

  return { system, user, maxTokens: 2000, temperature: 0.3 };
}

function buildSpeaking(exam, body) {
  const examName = EXAMS[exam];
  const taskKey = line(body.task, 24).toLowerCase();
  const taskLabel = SPEAKING_TASKS[exam][taskKey];
  if (!taskLabel) return { error: `Choose a valid speaking task for ${examName}.` };

  const prompt = text(body.prompt, 1500);
  const answer = text(body.answer, 6000);
  if (prompt.length < 5) return { error: 'Pick a practice question first.' };
  if (!answer) return { error: 'Speak or type your answer first.' };

  const words = countWords(answer);
  if (words < 3) return { error: 'Your answer is too short to evaluate. Try to say a little more.' };

  const isIelts = exam === 'ielts';
  let criteria;
  let modelRule;
  if (isIelts) {
    criteria = `exactly 3 items: "Fluency and Coherence", "Lexical Resource", "Grammatical Range and Accuracy". Each score is an IELTS band 0-9 (half bands allowed). Do NOT give a pronunciation score: you only have a transcript.`;
    modelRule = '"model_answer": a natural, high-scoring sample answer of about 60-100 words for the same question.';
  } else if (taskKey === 'read_aloud') {
    criteria = 'exactly 3 items: "Content Accuracy" (how closely the transcript matches the reference passage), "Fluency Indicators" (hesitations, repetition, incomplete phrases visible in the transcript), "Vocabulary and Grammar". Each score is a rough PTE-style score out of 90.';
    modelRule = '"model_answer": the reference passage split into 2-4 natural chunks using " / " to show where to pause, plus one short delivery tip. Do not write 60-100 words.';
  } else {
    criteria = 'exactly 3 items: "Content", "Fluency Indicators" (hesitations, repetition, incomplete phrases visible in the transcript), "Vocabulary and Grammar". Each score is a rough PTE-style score out of 90.';
    modelRule = '"model_answer": a correct short answer first, then the same answer in one full natural sentence.';
  }

  const overallRule = isIelts
    ? 'estimated IELTS band (0-9, half bands allowed, e.g. "6.5")'
    : 'estimated PTE score (10-90, e.g. "65")';

  const system = [
    `You are BandBuddy AI, a friendly and honest ${examName} speaking coach.`,
    "You receive a practice task, the question, and a TRANSCRIPT of the candidate's spoken answer (captured by speech-to-text or typed by the candidate).",
    'Estimate the level and give practical feedback. You cannot hear the audio, so never score pronunciation from the transcript.',
    'You are not an official examiner: scores are estimates only.',
    'Reply with ONE valid JSON object and nothing else (no markdown, no code fences).',
    'JSON shape: {"overall": string, "summary": string, "criteria": [{"name": string, "score": string, "feedback": string}], "strengths": [string], "improvements": [string], "model_answer": string}',
    'Rules:',
    `- "overall": ${overallRule}.`,
    `- "criteria": ${criteria}`,
    '- "summary": 2-3 sentences with the overall impression.',
    '- "strengths": 2-3 short points about what works well.',
    '- "improvements": 2-4 short, concrete points to speak more confidently and accurately.',
    `- ${modelRule}`,
    '- Judge only what the candidate said; do not invent content. Be encouraging but honest.',
    '- Plain text inside JSON values only: no markdown, no bullet symbols, no line breaks.'
  ].join('\n');

  const user = [
    `Exam: ${examName}`,
    `Task: ${taskLabel}`,
    taskKey === 'read_aloud' || !isIelts ? 'Reference / question:' : 'Question:',
    '"""',
    prompt,
    '"""',
    '',
    `Candidate's spoken answer (transcript, ${words} words):`,
    '"""',
    answer,
    '"""',
    '',
    'Evaluate this response and return the JSON.'
  ].join('\n');

  return { system, user, maxTokens: 1800, temperature: 0.3 };
}

function buildPlanner(exam, body) {
  const examName = EXAMS[exam];
  const levelKey = line(body.level, 20).toLowerCase();
  const level = LEVELS[levelKey];
  if (!level) return { error: 'Choose your current level.' };

  const target = line(body.target, 20);
  if (!target) return { error: 'Choose your target score.' };

  const daysLeft = Number(body.daysLeft);
  if (!Number.isFinite(daysLeft) || daysLeft < 1 || daysLeft > 180) {
    return { error: 'Exam date must be between 1 and 180 days from today.' };
  }

  const hours = Number(body.hoursPerDay);
  if (!HOURS_OPTIONS.includes(hours)) return { error: 'Choose how much time you can study per day.' };

  const daysPerWeek = Number(body.daysPerWeek);
  if (!Number.isInteger(daysPerWeek) || daysPerWeek < 3 || daysPerWeek > 7) {
    return { error: 'Study days per week must be between 3 and 7.' };
  }

  const weakAreas = (Array.isArray(body.weakAreas) ? body.weakAreas : [])
    .map((a) => line(a, 20).toLowerCase())
    .filter((a) => WEAK_AREAS.includes(a));
  const weakText = weakAreas.length ? weakAreas.join(', ') : 'none selected — keep the plan balanced';
  const isIelts = exam === 'ielts';
  const scoreWord = isIelts ? 'band' : 'score';

  const system = [
    `You are BandBuddy AI, an organised ${examName} study planner.`,
    "Create a realistic, motivating study plan using ONLY the student's inputs.",
    'You are not an official examiner and your plan is general guidance, not an official score prediction.',
    'Reply with ONE valid JSON object and nothing else (no markdown, no code fences).',
    'JSON shape: {"title": string, "summary": string, "weekly_milestones": [{"week": string, "focus": string, "target": string}], "this_week": [{"day": string, "focus": string, "tasks": [string]}], "tips": [string]}',
    'Rules:',
    '- "title": short plan title including the exam name and target.',
    '- "summary": 2-3 sentences describing the plan and the strategy.',
    '- "weekly_milestones": one entry per week until the exam, but AT MOST 8 entries. If the exam is less than 7 days away, use daily milestones ("Day 1" ... "Day N") instead of weeks. Each entry needs a focus area and a measurable target.',
    `- "this_week": exactly ${daysPerWeek} study days ("Day 1", "Day 2", ...). Each day has a focus and 2-4 specific practice tasks using real ${examName} task types and that fit into ${hours} hour(s) per day.`,
    '- Give extra time to the weak areas the student listed. Include active practice, review and mock-test time.',
    '- "tips": 3-5 short, practical preparation or exam-day tips.',
    '- Keep everything encouraging, specific and concise.',
    '- Plain text inside JSON values only: no markdown, no bullet symbols, no line breaks.'
  ].join('\n');

  const user = [
    `Exam: ${examName}`,
    `Current level: ${level}`,
    `Target ${scoreWord}: ${target}`,
    `Days left until the exam: ${daysLeft}`,
    `Study time available: about ${hours} hour(s) per day, ${daysPerWeek} days per week`,
    `Weak areas: ${weakText}`,
    '',
    `Build the study plan now and return the JSON.`
  ].join('\n');

  return { system, user, maxTokens: 3000, temperature: 0.5 };
}

function buildQuestion(exam, body) {
  const examName = EXAMS[exam];
  const taskKey = line(body.task, 20).toLowerCase();
  const task = WRITING_TASKS[exam][taskKey];
  if (!task) return { error: `Choose a valid writing task for ${examName}.` };

  const avoid = (Array.isArray(body.avoid) ? body.avoid : [])
    .map((q) => line(q, 280))
    .filter(Boolean)
    .slice(-8);
  const domain = TOPIC_DOMAINS[Math.floor(Math.random() * TOPIC_DOMAINS.length)];

  let taskRules;
  if (exam === 'ielts' && taskKey === 'task1') {
    taskRules = [
      'Task: IELTS Writing Task 1 (Academic).',
      'The candidate cannot see any chart, graph, map or picture, so the question must include ALL the data it refers to as plain text directly inside the prompt: a simple table (rows and columns using " | " separators), clearly labelled figures, a short numbered list of steps for a process, or a short text description of a map/plan.',
      'Choose ONE format only (for example a table of figures with 2-3 categories and 3-4 years, a list of percentages for a pie chart, a process with 5-6 steps, or a before/after plan). Do not mention any chart, graph, map or image that is not fully described in the text.',
      'End with the standard instruction: "Summarise the information by selecting and reporting the main features, and make comparisons where relevant. Write at least 150 words."',
      'Keep the whole question under about 230 words.'
    ];
  } else if (exam === 'ielts') {
    taskRules = [
      'Task: IELTS Writing Task 2 (Essay).',
      'Write an original essay prompt in the style of IELTS Writing Task 2: choose ONE type such as opinion (agree/disagree), discuss both views and give your opinion, advantages and disadvantages, problem and solution, or a two-part question. Do not include any data or tables.',
      'End with the standard instruction: "Give reasons for your answer and include any relevant examples from your own knowledge or experience. Write at least 250 words."',
      'Keep the whole question under about 90 words.'
    ];
  } else if (taskKey === 'swt') {
    taskRules = [
      'Task: PTE Summarize Written Text (SWT).',
      'Write an original short academic or general-interest passage of about 110-150 words that can be summarised in one sentence. Vary the topic and field (science, society, business, environment, technology, education, health, culture).',
      'Put the passage first, then on a new line add the instruction: "Summarise the passage above in ONE sentence of 5 to 75 words."',
      'Do not add a title, author, source or extra commentary.'
    ];
  } else {
    taskRules = [
      'Task: PTE Write Essay (WE).',
      'Write an original essay topic in the style of PTE Write Essay: a clear 1-2 sentence prompt that invites an argument, discussion or opinion. Do not include data or tables.',
      'End with the instruction: "Write a 200-300 word essay on this topic."',
      'Keep the whole question under about 60 words.'
    ];
  }

  const system = [
    `You are BandBuddy AI, a ${examName} teacher who writes fresh, original writing practice questions.`,
    `Create ONE brand-new practice question for ${examName} — ${task.label}.`,
    'Rules:',
    '- The topic and wording must be original. Never copy real past exam questions or well-known published practice questions, and never claim the question is a real or past exam question.',
    '- Vary the topic, context, names, numbers and wording on every request so each question feels new.',
    ...taskRules.map((r) => '- ' + r),
    '- Reply with ONE valid JSON object and nothing else (no markdown, no code fences): {"question": string}',
    '- All of the question text goes inside the "question" string, using \\n for line breaks. Use plain text only: no markdown formatting, no bold, no asterisks, no bullet symbols other than plain "-" or numbered lines. Do not add an answer, sample response or notes.'
  ].join('\n');

  const userLines = [
    `Exam: ${examName}`,
    `Writing task: ${task.label}`,
    'Write a new, original practice question for this task.',
    `For variety, you may anchor it in a context related to: ${domain}.`
  ];
  if (avoid.length) {
    userLines.push('', 'The student has already seen these questions. Do NOT repeat or closely paraphrase their topics or wording:');
    avoid.forEach((q, i) => userLines.push(`${i + 1}. ${q}`));
  } else {
    userLines.push('Make sure the topic is not one of the most common or overused practice questions.');
  }
  userLines.push('', 'Return the JSON now.');

  return { system, user: userLines.join('\n'), maxTokens: 2500, temperature: 0.8 };
}

/* ------------------------------------------------------------------ */
/* Groq call                                                           */
/* ------------------------------------------------------------------ */

function parseJsonLoose(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    const v = JSON.parse(cleaned);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch (_) {
    /* fall through */
  }
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start !== -1 && end > start) {
    try {
      const v = JSON.parse(cleaned.slice(start, end + 1));
      return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
    } catch (_) {
      /* ignore */
    }
  }
  return null;
}

function callGroq(apiKey, payload, signal) {
  return fetch(GROQ_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify(payload),
    signal
  });
}

async function askGroq({ system, user, maxTokens, temperature }) {
  const apiKey = (process.env.GROQ_API_KEY || '').trim();
  const model = (process.env.GROQ_MODEL || '').trim();
  if (!apiKey) {
    throw httpError(500, 'Server is not configured: GROQ_API_KEY is missing. Add it in your Vercel project environment variables.');
  }
  if (!model) {
    throw httpError(500, 'Server is not configured: GROQ_MODEL is missing. Add it in your Vercel project environment variables (e.g. openai/gpt-oss-120b).');
  }

  const basePayload = {
    model,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user }
    ],
    temperature,
    max_tokens: maxTokens
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  try {
    let upstream = await callGroq(apiKey, { ...basePayload, response_format: { type: 'json_object' } }, controller.signal);

    // Some Groq models reject JSON mode; retry once without response_format.
    if (upstream.status === 400) {
      let peek = '';
      try {
        const errBody = await upstream.clone().json();
        peek = String((errBody && errBody.error && errBody.error.message) || '').toLowerCase();
      } catch (_) {
        peek = '';
      }
      if (/response_format|json_object|json mode|json_object|not support/.test(peek) || peek === '') {
        upstream = await callGroq(apiKey, basePayload, controller.signal);
      }
    }

    const raw = await upstream.text();
    let data = null;
    try {
      data = JSON.parse(raw);
    } catch (_) {
      data = null;
    }

    if (!upstream.ok) {
      const msg = String((data && data.error && data.error.message) || '').toLowerCase();
      if (upstream.status === 401 || upstream.status === 403) {
        throw httpError(502, 'AI service authentication failed. Please check GROQ_API_KEY on the server.');
      }
      if (upstream.status === 429) {
        throw httpError(429, 'The AI service is busy right now (rate limit). Please wait a moment and try again.');
      }
      if (upstream.status === 404 || /decommissioned|does not exist|model_not_found|not found/.test(msg)) {
        throw httpError(502, 'The configured AI model is not available. Please check GROQ_MODEL on the server.');
      }
      if (upstream.status === 413 || upstream.status === 400) {
        throw httpError(502, 'The AI service could not process this request. Try shortening your text and try again.');
      }
      throw httpError(502, 'The AI service returned an error. Please try again in a moment.');
    }

    const content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (!content || typeof content !== 'string') {
      throw httpError(502, 'The AI service returned an empty response. Please try again.');
    }

    const parsed = parseJsonLoose(content);
    if (!parsed) {
      throw httpError(502, 'The AI returned an unexpected format. Please try again.');
    }
    return parsed;
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw httpError(504, 'The AI took too long to respond. Please try again.');
    }
    if (err && err.expose) throw err;
    console.error('[api/generate] upstream failure:', err);
    throw httpError(502, 'Could not reach the AI service. Please try again.');
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------ */
/* Result normalisation (keeps the frontend safe from odd AI output)   */
/* ------------------------------------------------------------------ */

function normalizeResult(section, raw) {
  const src = raw && typeof raw === 'object' ? raw : {};

  if (section === 'question') {
    return { question: text(src.question, 3500) };
  }

  if (section === 'planner') {
    const milestones = Array.isArray(src.weekly_milestones)
      ? src.weekly_milestones
          .map((m) => ({
            week: line(m && m.week, 40),
            focus: line(m && m.focus, 180),
            target: line(m && m.target, 180)
          }))
          .filter((m) => m.week || m.focus)
          .slice(0, 8)
      : [];

    const week = Array.isArray(src.this_week)
      ? src.this_week
          .map((d) => ({
            day: line(d && d.day, 24),
            focus: line(d && d.focus, 140),
            tasks: stringList(d && d.tasks, 5, 240)
          }))
          .filter((d) => d.day || d.focus)
          .slice(0, 7)
      : [];

    return {
      title: line(src.title, 120) || 'Your study plan',
      summary: line(src.summary, 800),
      weekly_milestones: milestones,
      this_week: week,
      tips: stringList(src.tips, 6, 260)
    };
  }

  const criteria = Array.isArray(src.criteria)
    ? src.criteria
        .map((c) => ({
          name: line(c && c.name, 60),
          score: line(c && c.score, 24),
          feedback: line(c && c.feedback, 460)
        }))
        .filter((c) => c.name)
        .slice(0, 6)
    : [];

  const result = {
    overall: line(src.overall, 16) || '—',
    summary: line(src.summary, 800),
    criteria,
    strengths: stringList(src.strengths, 5, 280),
    improvements: stringList(src.improvements, 6, 320)
  };

  if (section === 'writing') result.rewrite_tip = line(src.rewrite_tip, 520);
  else result.model_answer = line(src.model_answer, 1000);

  return result;
}

/* ------------------------------------------------------------------ */
/* Handler                                                             */
/* ------------------------------------------------------------------ */

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed. Use POST.' });
  }

  let body;
  try {
    body = await readBody(req);
  } catch (_) {
    body = null;
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return sendJson(res, 400, { error: 'Invalid request body. Send a JSON object.' });
  }

  const section = line(body.section, 20).toLowerCase();
  const exam = line(body.exam, 10).toLowerCase();

  if (!['writing', 'speaking', 'planner', 'question'].includes(section)) {
    return sendJson(res, 400, { error: 'Invalid section. Use writing, speaking, planner or question.' });
  }
  if (!EXAMS[exam]) {
    return sendJson(res, 400, { error: 'Choose a valid exam: IELTS or PTE.' });
  }

  let built;
  try {
    if (section === 'writing') built = buildWriting(exam, body);
    else if (section === 'speaking') built = buildSpeaking(exam, body);
    else if (section === 'question') built = buildQuestion(exam, body);
    else built = buildPlanner(exam, body);
  } catch (err) {
    console.error('[api/generate] prompt build error:', err);
    return sendJson(res, 400, { error: 'Could not read your request. Please check the form and try again.' });
  }

  if (built.error) {
    return sendJson(res, 400, { error: built.error });
  }

  try {
    const rawResult = await askGroq(built);
    const result = normalizeResult(section, rawResult);
    if (section === 'question' && !result.question) {
      throw httpError(502, 'The AI did not return a question. Please try again.');
    }
    return sendJson(res, 200, { section, exam, result });
  } catch (err) {
    if (err && err.expose) {
      return sendJson(res, err.status, { error: err.message });
    }
    console.error('[api/generate] unexpected error:', err);
    return sendJson(res, 500, { error: 'Something went wrong on the server. Please try again.' });
  }
};
