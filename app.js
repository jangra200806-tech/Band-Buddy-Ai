/* BandBuddy AI — frontend logic.
 * No API keys live here: every AI request goes to /api/generate (server-side proxy). */
(function () {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* Exam content                                                        */
  /* ------------------------------------------------------------------ */

  var EXAM_DATA = {
    ielts: {
      label: 'IELTS',
      writingTasks: [
        {
          value: 'task1',
          label: 'Task 1 — Academic (chart / process)',
          guide: 'Recommended: 150+ words'
        },
        {
          value: 'task2',
          label: 'Task 2 — Essay',
          guide: 'Recommended: 250+ words'
        }
      ],
      speakingTasks: [
        { value: 'part1', label: 'Part 1 — Interview' },
        { value: 'part2', label: 'Part 2 — Cue Card' },
        { value: 'part3', label: 'Part 3 — Discussion' }
      ],
      speakingQuestions: {
        part1: [
          'Where are you from, and what do you like most about your hometown?',
          'Do you work or are you a student? What do you enjoy about it?',
          'How often do you use mobile phones or computers in your daily life? Why?',
          'Do you prefer mornings or evenings? Why?',
          'What kind of music do you like, and when do you usually listen to it?',
          'Do you enjoy reading? What kind of things do you like to read?'
        ],
        part2: [
          'Describe a teacher who has influenced you.\nYou should say:\n• who this teacher is\n• what they taught you\n• what makes them special\nAnd explain how this teacher influenced you.',
          'Describe a memorable journey you have taken.\nYou should say:\n• where you went\n• who you went with\n• what you did there\nAnd explain why it was memorable.',
          'Describe a skill you would like to learn in the future.\nYou should say:\n• what the skill is\n• how you would learn it\n• how it would help you\nAnd explain why you want to learn it.',
          'Describe a piece of technology you use every day.\nYou should say:\n• what it is\n• how you use it\n• how long you have had it\nAnd explain why it is important to you.',
          'Describe a time you helped someone.\nYou should say:\n• who you helped\n• what the situation was\n• how you helped them\nAnd explain how you felt afterwards.'
        ],
        part3: [
          'Why do you think some people find it easier to learn new languages than others?',
          'How has technology changed the way people communicate in your country?',
          'Do you think schools should focus more on practical skills than on theory? Why?',
          'What are the advantages and disadvantages of working from home?',
          'Should governments spend more money on public transport than on new roads? Why?'
        ]
      },
      plannerTargets: ['5.0', '5.5', '6.0', '6.5', '7.0', '7.5', '8.0', '8.5'],
      targetLabel: 'Target band',
      targetDefault: '7.0'
    },

    pte: {
      label: 'PTE Academic',
      writingTasks: [
        {
          value: 'swt',
          label: 'Summarize Written Text (SWT)',
          guide: 'One sentence, 5–75 words'
        },
        {
          value: 'we',
          label: 'Write Essay (WE)',
          guide: '200–300 words'
        }
      ],
      speakingTasks: [
        { value: 'read_aloud', label: 'Read Aloud' },
        { value: 'short_answer', label: 'Answer Short Question' }
      ],
      speakingQuestions: {
        read_aloud: [
          'The library will be closed for renovation from the first to the fifteenth of next month. All borrowed books should be returned before the closure begins. Students who need quiet study space can use the reading room on the second floor of the main building.',
          'Scientists believe that regular physical activity improves not only heart health but also memory and concentration. Even a short walk of twenty minutes each day can make a noticeable difference to both mood and mental performance.',
          "Many small businesses now rely on digital tools to manage their finances, communicate with customers, and advertise their services. Learning these tools is no longer optional for anyone who wants to remain competitive in today's market.",
          'The city council has announced a new plan to plant ten thousand trees over the next five years. Volunteers are invited to join the first planting event, which will take place in Green Park on Sunday morning.'
        ],
        short_answer: [
          'What do we call the season between summer and winter?',
          'How many minutes are there in two hours?',
          "What is the opposite of 'ancient'?",
          'Which planet is closest to the Sun?',
          'What do we call a person who studies the weather?',
          'Which continent is the Sahara Desert located in?'
        ]
      },
      plannerTargets: ['40', '45', '50', '55', '60', '65', '70', '75', '79', '86'],
      targetLabel: 'Target score',
      targetDefault: '65'
    }
  };

  var MOCK_PLAN = {
    ielts: {
      title: 'IELTS Mini Mock Test',
      writing: { label: 'Task 2 — Essay', seconds: 30 * 60, timeLabel: '30 min', guide: 'Recommended: 250+ words' },
      speaking: { label: 'Part 2 — Cue Card', seconds: 3 * 60, timeLabel: '3 min', guide: 'Speak or type your answer' }
    },
    pte: {
      title: 'PTE Academic Mini Mock Test',
      writing: { label: 'Write Essay (WE)', seconds: 20 * 60, timeLabel: '20 min', guide: 'Recommended: 200–300 words' },
      speaking: { label: 'Read Aloud', seconds: 3 * 60, timeLabel: '3 min', guide: 'Read the passage aloud, or type it' }
    }
  };

  /* ------------------------------------------------------------------ */
  /* State + tiny DOM helpers                                            */
  /* ------------------------------------------------------------------ */

  function blankMockState() {
    return {
      phase: 'idle',
      exam: '',
      seq: 0,
      step: 0,
      questions: null,
      answers: { writing: '', speaking: '' },
      wordCounts: { writing: 0, speaking: 0 },
      skipped: { writing: false, speaking: false },
      writingResult: null,
      speakingResult: null,
      report: null,
      error: '',
      notice: '',
      evaluatingStep: '',
      autoTriggered: false,
      timerId: null,
      endsAt: 0,
      stepSeconds: 0,
      remainingMs: 0,
      recognition: null,
      listening: false,
      ignoreMockTranscript: false,
      baseText: '',
      committed: '',
      speechError: ''
    };
  }

  var state = {
    exam: 'ielts',
    questionIndex: -1,
    currentQuestion: '',
    recognition: null,
    listening: false,
    baseText: '',
    committed: '',
    ignoreTranscript: false,
    speechError: '',
    writingTaskValue: '',
    writingQuestionSeq: 0,
    recentWritingQuestions: [],
    challenge: null,
    challengeSeq: 0,
    wordsOpen: false,
    mock: blankMockState()
  };

  // Latest feedback per section, kept so Word Coach saves and the Hinglish toggle can act on it.
  var feedbackState = { writing: null, speaking: null };
  var plannerState = { result: null };

  var STORAGE_KEYS = {
    streak: 'bandbuddy_streak_v1',
    words: 'bandbuddy_words_v1',
    daily: 'bandbuddy_daily_v1',
    exam: 'bandbuddy_exam_v1',
    writing: 'bandbuddy_writing_v1',
    speaking: 'bandbuddy_speaking_v1',
    planner: 'bandbuddy_planner_v1',
    mock: 'bandbuddy_mock_v1',
    chat: 'bandbuddy_chat_v1'
  };

  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function $$(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function countWords(value) {
    var t = String(value || '').trim();
    return t ? t.split(/\s+/).length : 0;
  }

  function scoreRingPercent(score, exam) {
    var n = parseFloat(String(score == null ? '' : score).replace(',', '.'));
    if (!isFinite(n) || n <= 0) return 0;
    var max = exam === 'ielts' ? 9 : 90;
    return Math.max(0, Math.min(100, (n / max) * 100));
  }

  function scoreBadgeHtml(score, label, exam) {
    var shown = score || '—';
    var pct = scoreRingPercent(shown, exam);
    return '<div class="score-badge score-ring" style="--ring-pct:' + pct.toFixed(1) + '" role="img" aria-label="' + esc(label + ': ' + shown) + '">' +
      '<span class="score-ring-inner"><span class="score-value">' + esc(shown) + '</span>' +
      '<span class="score-label">' + esc(label) + '</span></span></div>';
  }

  function updateCount(inputSel, countSel) {
    var words = countWords($(inputSel).value);
    $(countSel).textContent = words + (words === 1 ? ' word' : ' words');
  }

  function fillSelect(select, options, selectedValue) {
    select.innerHTML = options
      .map(function (o) {
        return '<option value="' + esc(o.value) + '">' + esc(o.label) + '</option>';
      })
      .join('');
    if (selectedValue && options.some(function (o) { return o.value === selectedValue; })) {
      select.value = selectedValue;
    }
  }

  function setError(el, message) {
    if (!message) {
      el.hidden = true;
      el.textContent = '';
      return;
    }
    el.textContent = message;
    el.hidden = false;
  }

  /* ------------------------------------------------------------------ */
  /* Result rendering (everything from the AI is escaped)                */
  /* ------------------------------------------------------------------ */

  function listHtml(items) {
    if (!Array.isArray(items) || !items.length) return '';
    return '<ul>' + items.map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul>';
  }

  function renderScoreResult(result, exam, kind) {
    var scoreLabel = exam === 'ielts' ? 'Estimated band' : 'Estimated score';
    var criteria = Array.isArray(result.criteria) ? result.criteria : [];
    var extraTitle = kind === 'writing' ? 'Try this next time' : 'Sample answer';
    var extra = kind === 'writing' ? result.rewrite_tip : result.model_answer;
    var html = '';

    html += '<div class="result-head">' +
      scoreBadgeHtml(result.overall, scoreLabel, exam) +
      '<p class="result-summary">' + esc(result.summary || '') + '</p>' +
      '</div>';

    if (criteria.length) {
      html += '<div class="plan-block"><h4>Criteria breakdown</h4><div class="criteria-grid">' +
        criteria.map(function (c) {
          return '<div class="criterion"><div class="criterion-top"><h5>' + esc(c.name) + '</h5>' +
            '<span class="criterion-score">' + esc(c.score || '—') + '</span></div>' +
            '<p>' + esc(c.feedback || '') + '</p></div>';
        }).join('') +
        '</div></div>';
    }

    var hasStrengths = Array.isArray(result.strengths) && result.strengths.length;
    var hasImprovements = Array.isArray(result.improvements) && result.improvements.length;
    if (hasStrengths || hasImprovements) {
      html += '<div class="feedback-grid">';
      if (hasStrengths) {
        html += '<div class="feedback-box good"><h4>✅ What works well</h4>' + listHtml(result.strengths) + '</div>';
      }
      if (hasImprovements) {
        html += '<div class="feedback-box improve"><h4>📈 How to improve</h4>' + listHtml(result.improvements) + '</div>';
      }
      html += '</div>';
    }

    if (extra) {
      html += '<div class="tip-box"><h4>' + esc(extraTitle) + '</h4><p>' + esc(extra) + '</p></div>';
    }

    return html;
  }

  function wordCoachHtml(result, section) {
    var words = Array.isArray(result.word_coach) ? result.word_coach : [];
    if (!words.length) return '';
    var items = words.map(function (w, i) {
      var saved = isWordSaved(w);
      return '<li class="wc-item"><div class="wc-body">' +
        '<div class="wc-words"><span class="wc-orig">' + esc(w.original) + '</span>' +
        '<span class="wc-arrow" aria-hidden="true">→</span>' +
        '<span class="wc-better">' + esc(w.better) + '</span></div>' +
        (w.meaning ? '<p class="wc-meaning"><strong>Meaning:</strong> ' + esc(w.meaning) + '</p>' : '') +
        (w.example ? '<p class="wc-example"><strong>Example:</strong> ' + esc(w.example) + '</p>' : '') +
        '</div><button type="button" class="btn-save' + (saved ? ' saved' : '') + '" data-action="save-word" data-section="' + esc(section) + '" data-index="' + i + '"' + (saved ? ' disabled' : '') + '>' +
        (saved ? '✓ Saved' : 'Save') + '</button></li>';
    }).join('');
    return '<div class="word-coach"><h4>📚 Word Coach <span class="wc-sub">— better words for your answer</span></h4>' +
      '<ul class="wc-list">' + items + '</ul></div>';
  }

  function hinglishButtonHtml(st, section) {
    if (st.hinglishLoading) {
      return '<button type="button" class="btn-hinglish" disabled><span class="spinner" aria-hidden="true"></span>Hinglish mein samjha rahe hain…</button>';
    }
    var showing = !!(st.showHinglish && st.hinglish);
    return '<button type="button" class="btn-hinglish" data-action="toggle-hinglish" data-section="' + esc(section) + '" aria-pressed="' + (showing ? 'true' : 'false') + '">' +
      (showing ? '↩️ Show English feedback' : '🗣️ Hinglish mein samjhao') + '</button>';
  }

  function renderHinglishResult(hing, orig, exam, section) {
    var scoreLabel = exam === 'ielts' ? 'Estimated band' : 'Estimated score';
    var criteria = Array.isArray(orig.criteria) ? orig.criteria : [];
    var hCriteria = Array.isArray(hing.criteria) ? hing.criteria : [];
    var byName = {};
    hCriteria.forEach(function (c) { if (c && c.name) byName[String(c.name).toLowerCase()] = c; });
    var html = '';

    html += '<div class="result-head">' +
      scoreBadgeHtml(orig.overall, scoreLabel, exam) +
      '<div class="result-head-text"><p class="hinglish-tag">Aasaan Hinglish mein feedback</p>' +
      '<p class="result-summary">' + esc(hing.summary || orig.summary || '') + '</p></div>' +
      '</div>';

    if (criteria.length) {
      html += '<div class="plan-block"><h4>Criteria breakdown</h4><div class="criteria-grid">' +
        criteria.map(function (c, i) {
          var hc = byName[String(c.name || '').toLowerCase()] || hCriteria[i] || {};
          return '<div class="criterion"><div class="criterion-top"><h5>' + esc(c.name) + '</h5>' +
            '<span class="criterion-score">' + esc(c.score || '—') + '</span></div>' +
            '<p>' + esc(hc.feedback || c.feedback || '') + '</p></div>';
        }).join('') +
        '</div></div>';
    }

    var strengths = Array.isArray(hing.strengths) && hing.strengths.length ? hing.strengths : orig.strengths;
    var improvements = Array.isArray(hing.improvements) && hing.improvements.length ? hing.improvements : orig.improvements;
    var hasStrengths = Array.isArray(strengths) && strengths.length;
    var hasImprovements = Array.isArray(improvements) && improvements.length;
    if (hasStrengths || hasImprovements) {
      html += '<div class="feedback-grid">';
      if (hasStrengths) {
        html += '<div class="feedback-box good"><h4>✅ Kya achha laga</h4>' + listHtml(strengths) + '</div>';
      }
      if (hasImprovements) {
        html += '<div class="feedback-box improve"><h4>📈 Kaise improve karein</h4>' + listHtml(improvements) + '</div>';
      }
      html += '</div>';
    }

    var origExtra = section === 'writing' ? orig.rewrite_tip : orig.model_answer;
    var tip = hing.tip || origExtra;
    if (tip) {
      var extraTitle = section === 'writing' ? 'Agli baar aise likho' : 'Sample answer';
      html += '<div class="tip-box"><h4>' + esc(extraTitle) + '</h4><p>' + esc(tip) + '</p></div>';
    }

    html += wordCoachHtml(orig, section);
    return html;
  }

  function renderFeedbackView(section) {
    var el = section === 'writing' ? $('#writing-result') : $('#speaking-result');
    var st = feedbackState[section];
    if (!st) {
      el.hidden = true;
      el.innerHTML = '';
      return;
    }
    var html = '<div class="result-tools">' + hinglishButtonHtml(st, section) + '</div>';
    if (st.hinglishError) {
      html += '<div class="alert error hinglish-error" role="alert">' + esc(st.hinglishError) + '</div>' +
        '<button type="button" class="btn btn-secondary retry-btn hinglish-retry" data-action="toggle-hinglish" data-section="' + esc(section) + '">🔄 Try again</button>';
    }
    if (st.showHinglish && st.hinglish) {
      html += renderHinglishResult(st.hinglish, st.result, st.exam, section);
    } else {
      html += renderScoreResult(st.result, st.exam, section) + wordCoachHtml(st.result, section);
    }
    el.hidden = false;
    el.innerHTML = html;
  }

  function showFeedback(section, exam, result) {
    feedbackState[section] = {
      exam: exam,
      result: result,
      hinglish: null,
      hinglishLoading: false,
      hinglishError: '',
      showHinglish: false
    };
    renderFeedbackView(section);
    persistSectionProgress(section);
  }

  function toggleHinglish(section) {
    var st = feedbackState[section];
    if (!st || st.hinglishLoading) return;

    if (st.hinglish) {
      st.showHinglish = !st.showHinglish;
      st.hinglishError = '';
      renderFeedbackView(section);
      persistSectionProgress(section);
      return;
    }

    var fb = st.result || {};
    var tip = section === 'writing' ? fb.rewrite_tip : fb.model_answer;
    var payload = {
      section: 'hinglish',
      exam: st.exam,
      skill: section,
      feedback: {
        summary: fb.summary || '',
        criteria: (Array.isArray(fb.criteria) ? fb.criteria : []).map(function (c) {
          return { name: c.name || '', score: c.score || '', feedback: c.feedback || '' };
        }),
        strengths: Array.isArray(fb.strengths) ? fb.strengths : [],
        improvements: Array.isArray(fb.improvements) ? fb.improvements : [],
        tip: tip || ''
      }
    };

    st.hinglishLoading = true;
    st.hinglishError = '';
    renderFeedbackView(section);

    callAI(payload).then(function (hing) {
      if (feedbackState[section] !== st) return;
      st.hinglish = hing;
      st.hinglishLoading = false;
      st.showHinglish = true;
      st.hinglishError = '';
      renderFeedbackView(section);
      persistSectionProgress(section);
    }).catch(function (err) {
      if (feedbackState[section] !== st) return;
      st.hinglishLoading = false;
      st.hinglishError = 'Hinglish explanation load nahi hua: ' + ((err && err.message) ? err.message : 'Something went wrong.') + ' Neeche Try again dabayein.';
      renderFeedbackView(section);
    });
  }

  function handleResultClick(e) {
    var btn = e.target && e.target.closest ? e.target.closest('button[data-action]') : null;
    if (!btn) return;
    var action = btn.dataset.action;
    var section = btn.dataset.section;
    if (action === 'save-word') {
      var st = feedbackState[section];
      var idx = Number(btn.dataset.index);
      var w = st && st.result && Array.isArray(st.result.word_coach) ? st.result.word_coach[idx] : null;
      if (!w) return;
      if (addSavedWord(w)) {
        btn.disabled = true;
        btn.classList.add('saved');
        btn.textContent = '✓ Saved';
      }
      return;
    }
    if (action === 'toggle-hinglish') toggleHinglish(section);
  }

  function initFeedbackTools() {
    $('#writing-result').addEventListener('click', handleResultClick);
    $('#speaking-result').addEventListener('click', handleResultClick);
  }

  function renderPlanResult(result) {
    var milestones = Array.isArray(result.weekly_milestones) ? result.weekly_milestones : [];
    var week = Array.isArray(result.this_week) ? result.this_week : [];
    var tips = Array.isArray(result.tips) ? result.tips : [];
    var html = '';

    html += '<div class="plan-head"><h3>' + esc(result.title || 'Your study plan') + '</h3>' +
      '<p class="result-summary">' + esc(result.summary || '') + '</p></div>';

    if (milestones.length) {
      html += '<div class="plan-block"><h4>Milestones</h4><ol class="timeline">' +
        milestones.map(function (m) {
          return '<li><span class="week-tag">' + esc(m.week) + '</span><div>' +
            '<p class="m-focus">' + esc(m.focus) + '</p>' +
            (m.target ? '<p class="m-target">🎯 ' + esc(m.target) + '</p>' : '') +
            '</div></li>';
        }).join('') +
        '</ol></div>';
    }

    if (week.length) {
      html += '<div class="plan-block"><h4>Your week</h4><div class="day-grid">' +
        week.map(function (d) {
          return '<div class="day-card"><h5>' + esc(d.day) + '</h5>' +
            '<p class="day-focus">' + esc(d.focus) + '</p>' + listHtml(d.tasks) + '</div>';
        }).join('') +
        '</div></div>';
    }

    if (tips.length) {
      html += '<div class="tip-box"><h4>💡 Quick tips</h4>' + listHtml(tips) + '</div>';
    }

    return html;
  }

  /* ------------------------------------------------------------------ */
  /* Loading / API                                                       */
  /* ------------------------------------------------------------------ */

  function showLoading(resultEl, message) {
    resultEl.hidden = false;
    resultEl.innerHTML = '<div class="loading-box"><span class="spinner" aria-hidden="true"></span><span>' + esc(message) + '</span></div>';
  }

  function showError(resultEl, message, retry) {
    resultEl.hidden = false;
    var html = '<div class="alert error" role="alert">' + esc(message) + '</div>';
    if (retry) {
      html += '<button type="button" class="btn btn-secondary retry-btn" data-retry="' + esc(retry) + '">🔄 Try again</button>';
    }
    resultEl.innerHTML = html;
  }

  function triggerFormSubmit(selector) {
    var formEl = $(selector);
    if (!formEl) return;
    formEl.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  }

  function initRetryButtons() {
    ['writing-result', 'speaking-result', 'planner-result'].forEach(function (id) {
      var el = $('#' + id);
      if (!el) return;
      el.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('button[data-retry]') : null;
        if (!btn) return;
        var kind = btn.dataset.retry;
        if (kind === 'writing') triggerFormSubmit('#writing-form');
        else if (kind === 'speaking') triggerFormSubmit('#speaking-form');
        else if (kind === 'planner') triggerFormSubmit('#planner-form');
      });
    });
  }

  function setBusy(btn, busy, busyLabel) {
    if (!btn.dataset.idleLabel) {
      var firstLabel = $('.btn-label', btn);
      btn.dataset.idleLabel = firstLabel ? firstLabel.textContent : btn.textContent;
    }
    btn.disabled = !!busy;
    if (busy) {
      btn.innerHTML = '<span class="spinner" aria-hidden="true"></span><span class="btn-label">' + esc(busyLabel) + '</span>';
    } else {
      btn.innerHTML = '<span class="btn-label">' + esc(btn.dataset.idleLabel) + '</span>';
    }
  }

  function callAI(payload) {
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 45000);
    return fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal
    }).then(function (res) {
      return res.json().catch(function () { return null; }).then(function (data) {
        if (!res.ok) {
          var msg = data && data.error ? data.error : 'Something went wrong (HTTP ' + res.status + '). Please try again.';
          throw new Error(msg);
        }
        if (!data || !data.result) {
          throw new Error('The server sent an unexpected response. Please try again.');
        }
        return data.result;
      });
    }, function (err) {
      if (err && err.name === 'AbortError') {
        throw new Error('The request timed out. Please check your connection and try again.');
      }
      throw new Error('Network error — could not reach the server. Check your connection and try again.');
    }).finally(function () {
      clearTimeout(timer);
    });
  }

  /* ------------------------------------------------------------------ */
  /* English-to-Hindi question translation                               */
  /* ------------------------------------------------------------------ */

  var translationState = {};

  var TRANSLATION_TARGETS = {
    writing: {
      button: '#writing-translate-btn',
      panel: '#writing-translation',
      source: function () {
        return $('#writing-prompt') ? $('#writing-prompt').value.trim() : '';
      }
    },
    speaking: {
      button: '#speaking-translate-btn',
      panel: '#speaking-translation',
      source: function () {
        return state.currentQuestion ? String(state.currentQuestion).trim() : '';
      }
    },
    mock: {
      button: '#mock-translate-btn',
      panel: '#mock-translation',
      source: function () {
        var m = state.mock;
        if (!m || m.phase !== 'running') return '';
        var skill = m.step === 0 ? 'writing' : 'speaking';
        var q = m.questions && m.questions[skill];
        return q && q.prompt ? String(q.prompt).trim() : '';
      }
    },
    challenge: {
      button: '#challenge-translate-btn',
      panel: '#challenge-translation',
      source: function () {
        return state.challenge && state.challenge.prompt ? String(state.challenge.prompt).trim() : '';
      }
    }
  };

  function translationSource(section) {
    var target = TRANSLATION_TARGETS[section];
    if (!target) return '';
    try { return target.source() || ''; } catch (_) { return ''; }
  }

  function updateTranslationUI(section) {
    var target = TRANSLATION_TARGETS[section];
    if (!target) return;
    var btn = $(target.button);
    var panel = $(target.panel);
    if (!btn || !panel) return;

    var source = translationSource(section);
    var st = translationState[section] || null;
    if (st && (st.source !== source || st.exam !== state.exam)) {
      st = null;
      translationState[section] = null;
    }

    if (!source) {
      btn.hidden = true;
      btn.disabled = false;
      btn.textContent = '🇮🇳 Translate to Hindi';
      btn.setAttribute('aria-expanded', 'false');
      panel.hidden = true;
      panel.innerHTML = '';
      return;
    }

    btn.hidden = false;
    if (!st) {
      btn.disabled = false;
      btn.textContent = '🇮🇳 Translate to Hindi';
      btn.setAttribute('aria-expanded', 'false');
      panel.hidden = true;
      panel.innerHTML = '';
      return;
    }

    if (st.loading) {
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner" aria-hidden="true"></span>Hindi mein translate ho raha hai…';
      btn.setAttribute('aria-expanded', 'true');
      panel.hidden = false;
      panel.innerHTML = '<div class="loading-box" role="status"><span class="spinner" aria-hidden="true"></span><span>Question ka Hindi translation ban raha hai…</span></div>';
      return;
    }

    if (st.error) {
      btn.disabled = false;
      btn.textContent = '🔄 Dobara try karo';
      btn.setAttribute('aria-expanded', 'true');
      panel.hidden = false;
      panel.innerHTML = '<div class="alert error" role="alert">Hindi translation load nahi hua: ' + esc(st.error) + '</div>';
      return;
    }

    btn.disabled = false;
    btn.textContent = st.visible ? '🙈 Hide Hindi' : '🇮🇳 Translate to Hindi';
    btn.setAttribute('aria-expanded', st.visible ? 'true' : 'false');
    if (!st.visible) {
      panel.hidden = true;
      panel.innerHTML = '';
      return;
    }
    panel.hidden = false;
    panel.innerHTML = '<div class="translation-card">' +
      '<p class="translation-label">🇮🇳 हिंदी अनुवाद</p>' +
      '<p class="translation-text" lang="hi">' + esc(st.translation) + '</p>' +
      '</div>';
  }

  function invalidateTranslation(section) {
    if (!TRANSLATION_TARGETS[section]) return;
    translationState[section] = null;
    updateTranslationUI(section);
  }

  function toggleTranslation(section) {
    var target = TRANSLATION_TARGETS[section];
    if (!target) return;
    var source = translationSource(section);
    if (!source) return;

    var st = translationState[section] || null;
    if (st && (st.source !== source || st.exam !== state.exam)) st = null;

    if (st && st.translation) {
      st.visible = !st.visible;
      updateTranslationUI(section);
      return;
    }
    if (st && st.loading) return;

    var entry = {
      source: source,
      exam: state.exam,
      visible: true,
      loading: true,
      translation: '',
      error: '',
      seq: (st && st.seq ? st.seq : 0) + 1
    };
    translationState[section] = entry;
    updateTranslationUI(section);

    callAI({ section: 'translate_hindi', exam: state.exam, text: source }).then(function (result) {
      if (translationState[section] !== entry) return;
      var translated = result && result.translation ? String(result.translation).trim() : '';
      if (!translated) throw new Error('AI se Hindi translation nahi mili. Please try again.');
      entry.translation = translated;
      entry.loading = false;
      entry.error = '';
      updateTranslationUI(section);
    }).catch(function (err) {
      if (translationState[section] !== entry) return;
      entry.loading = false;
      entry.translation = '';
      entry.error = (err && err.message) ? err.message : 'Something went wrong. Please try again.';
      updateTranslationUI(section);
    });
  }

  function initTranslator() {
    document.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-translate-section]') : null;
      if (!btn) return;
      toggleTranslation(btn.getAttribute('data-translate-section') || '');
    });
  }

  /* ------------------------------------------------------------------ */
  /* Local storage helpers, practice streak, My Words                    */
  /* ------------------------------------------------------------------ */

  function storageGet(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      if (!raw) return fallback;
      var parsed = JSON.parse(raw);
      return parsed == null ? fallback : parsed;
    } catch (_) {
      return fallback;
    }
  }

  function storageSet(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (_) {
      return false;
    }
  }

  function storageRemove(key) {
    try {
      window.localStorage.removeItem(key);
    } catch (_) { /* ignore unavailable storage */ }
  }

  function serializeFeedback(section) {
    var st = feedbackState[section];
    if (!st || !st.result || typeof st.result !== 'object') return null;
    return {
      exam: st.exam === 'pte' ? 'pte' : 'ielts',
      result: st.result,
      hinglish: st.hinglish && typeof st.hinglish === 'object' ? st.hinglish : null,
      showHinglish: !!(st.showHinglish && st.hinglish)
    };
  }

  function restoreFeedbackSection(section, saved) {
    if (!saved || typeof saved !== 'object' || !saved.result || typeof saved.result !== 'object') {
      feedbackState[section] = null;
      renderFeedbackView(section);
      return false;
    }
    feedbackState[section] = {
      exam: saved.exam === 'pte' ? 'pte' : 'ielts',
      result: saved.result,
      hinglish: saved.hinglish && typeof saved.hinglish === 'object' ? saved.hinglish : null,
      hinglishLoading: false,
      hinglishError: '',
      showHinglish: !!(saved.showHinglish && saved.hinglish)
    };
    renderFeedbackView(section);
    return true;
  }

  function persistSectionProgress(section) {
    if (section === 'writing') persistWritingProgress();
    else if (section === 'speaking') persistSpeakingProgress();
  }

  function persistWritingProgress() {
    if (!$('#writing-prompt') || !$('#writing-answer')) return;
    var prompt = $('#writing-prompt').value;
    var answer = $('#writing-answer').value;
    var task = $('#writing-task') ? $('#writing-task').value : '';
    var fb = serializeFeedback('writing');
    if (!prompt.trim() && !answer.trim() && !fb) {
      storageRemove(STORAGE_KEYS.writing);
      return;
    }
    storageSet(STORAGE_KEYS.writing, {
      v: 1,
      exam: state.exam,
      task: task,
      prompt: prompt,
      answer: answer,
      feedback: fb
    });
  }

  function restoreWritingProgress() {
    var saved = storageGet(STORAGE_KEYS.writing, null);
    if (!saved || typeof saved !== 'object' || saved.exam !== state.exam) return false;
    var cfg = EXAM_DATA[state.exam];
    var task = String(saved.task || '');
    if (!cfg || !cfg.writingTasks.some(function (t) { return t.value === task; })) return false;
    var prompt = typeof saved.prompt === 'string' ? saved.prompt : '';
    var answer = typeof saved.answer === 'string' ? saved.answer : '';
    if (!prompt.trim() && !answer.trim() && !saved.feedback) return false;

    $('#writing-task').value = task;
    syncWritingTask();
    $('#writing-prompt').value = prompt;
    $('#writing-answer').value = answer;
    updateCount('#writing-answer', '#writing-count');
    var resultEl = $('#writing-result');
    resultEl.hidden = true;
    resultEl.innerHTML = '';
    setError($('#writing-error'), '');
    setError($('#writing-question-error'), '');
    var statusEl = $('#writing-question-status');
    if (statusEl) {
      statusEl.textContent = '';
      statusEl.classList.remove('is-loading');
    }
    feedbackState.writing = null;
    if (saved.feedback) restoreFeedbackSection('writing', saved.feedback);
    updateTranslationUI('writing');
    return true;
  }

  function persistSpeakingProgress() {
    if (!$('#speaking-question') || !$('#speaking-answer')) return;
    var taskEl = $('#speaking-task');
    storageSet(STORAGE_KEYS.speaking, {
      v: 1,
      exam: state.exam,
      task: taskEl ? taskEl.value : '',
      question: state.currentQuestion || '',
      questionIndex: state.questionIndex,
      answer: $('#speaking-answer').value,
      feedback: serializeFeedback('speaking')
    });
  }

  function restoreSpeakingProgress() {
    var saved = storageGet(STORAGE_KEYS.speaking, null);
    if (!saved || typeof saved !== 'object' || saved.exam !== state.exam) return false;
    var cfg = EXAM_DATA[state.exam];
    var task = String(saved.task || '');
    if (!cfg || !cfg.speakingTasks.some(function (t) { return t.value === task; })) return false;
    var question = typeof saved.question === 'string' ? saved.question : '';
    if (!question.trim()) return false;

    $('#speaking-task').value = task;
    state.currentQuestion = question;
    state.questionIndex = typeof saved.questionIndex === 'number' && isFinite(saved.questionIndex)
      ? Math.floor(saved.questionIndex)
      : -1;
    $('#speaking-question').textContent = question;
    $('#speaking-answer').value = typeof saved.answer === 'string' ? saved.answer : '';
    updateCount('#speaking-answer', '#speaking-count');
    var resultEl = $('#speaking-result');
    resultEl.hidden = true;
    resultEl.innerHTML = '';
    setError($('#speaking-error'), '');
    feedbackState.speaking = null;
    if (saved.feedback) restoreFeedbackSection('speaking', saved.feedback);
    updateTranslationUI('speaking');
    return true;
  }

  function plannerFormSnapshot() {
    if (!$('#planner-form')) return null;
    return {
      level: $('#plan-level') ? $('#plan-level').value : '',
      target: $('#plan-target') ? $('#plan-target').value : '',
      date: $('#plan-date') ? $('#plan-date').value : '',
      hours: $('#plan-hours') ? $('#plan-hours').value : '',
      days: $('#plan-days') ? $('#plan-days').value : '',
      weakAreas: $$('#planner-form input[name="weak"]:checked').map(function (cb) { return cb.value; })
    };
  }

  function persistPlannerProgress() {
    var form = plannerFormSnapshot();
    if (!form) return;
    storageSet(STORAGE_KEYS.planner, {
      v: 1,
      exam: state.exam,
      form: form,
      result: plannerState.result && typeof plannerState.result === 'object' ? plannerState.result : null
    });
  }

  function restorePlannerProgress() {
    var saved = storageGet(STORAGE_KEYS.planner, null);
    if (!saved || typeof saved !== 'object' || saved.exam !== state.exam) return false;
    var form = saved.form && typeof saved.form === 'object' ? saved.form : null;
    if (!form) return false;

    function setSelect(selector, value, allowed) {
      var el = $(selector);
      if (el && allowed.indexOf(value) !== -1) el.value = value;
    }
    setSelect('#plan-level', String(form.level || ''), ['beginner', 'intermediate', 'advanced']);
    var targetValues = $$('#plan-target option').map(function (o) { return o.value; });
    setSelect('#plan-target', String(form.target || ''), targetValues);
    setSelect('#plan-hours', String(form.hours || ''), ['0.5', '1', '1.5', '2', '3']);
    setSelect('#plan-days', String(form.days || ''), ['3', '4', '5', '6', '7']);

    var dateEl = $('#plan-date');
    var dateValue = String(form.date || '');
    if (dateEl && /^\d{4}-\d{2}-\d{2}$/.test(dateValue)) dateEl.value = dateValue;

    var weak = Array.isArray(form.weakAreas) ? form.weakAreas.map(String) : [];
    $$('#planner-form input[name="weak"]').forEach(function (cb) {
      cb.checked = weak.indexOf(cb.value) !== -1;
    });

    var resultEl = $('#planner-result');
    if (saved.result && typeof saved.result === 'object') {
      plannerState.result = saved.result;
      resultEl.innerHTML = renderPlanResult(saved.result);
      resultEl.hidden = false;
    } else {
      plannerState.result = null;
      resultEl.hidden = true;
      resultEl.innerHTML = '';
    }
    return true;
  }

  function todayStr() {
    return toInputDate(new Date());
  }

  function shiftDateStr(dateStr, delta) {
    var p = String(dateStr).split('-').map(Number);
    var d = new Date(p[0], (p[1] || 1) - 1, (p[2] || 1) + delta);
    return toInputDate(d);
  }

  function getStreak() {
    var s = storageGet(STORAGE_KEYS.streak, null);
    if (!s || typeof s !== 'object') return { current: 0, longest: 0, lastDate: '' };
    return {
      current: Math.max(0, Math.floor(Number(s.current) || 0)),
      longest: Math.max(0, Math.floor(Number(s.longest) || 0)),
      lastDate: typeof s.lastDate === 'string' ? s.lastDate : ''
    };
  }

  function effectiveStreak(s, today) {
    if (!s.lastDate) return 0;
    if (s.lastDate === today || s.lastDate === shiftDateStr(today, -1)) return s.current;
    return 0;
  }

  function renderStreak() {
    var badge = $('#streak-badge');
    var textEl = $('#streak-text');
    var subEl = $('#streak-sub');
    if (!badge || !textEl || !subEl) return;
    var today = todayStr();
    var s = getStreak();
    var current = effectiveStreak(s, today);
    textEl.textContent = current + '-day streak';
    badge.classList.toggle('active', current > 0);
    badge.title = 'Best streak: ' + (s.longest || 0) + ' days';
    if (current > 0) {
      subEl.textContent = s.lastDate === today
        ? 'Aaj ki practice ho gayi! Kal bhi aana taaki streak bani rahe.'
        : 'Aaj practice karo taaki streak continue rahe!';
    } else {
      subEl.textContent = 'Aaj practice karke apna streak shuru karo!';
    }
  }

  /** Call after any successful practice (writing check, speaking feedback, study plan). */
  function recordPractice() {
    var today = todayStr();
    var s = getStreak();
    if (s.lastDate !== today) {
      if (s.lastDate === shiftDateStr(today, -1)) s.current += 1;
      else s.current = 1;
      s.longest = Math.max(s.longest, s.current);
      s.lastDate = today;
      storageSet(STORAGE_KEYS.streak, s);
    }
    renderStreak();
  }

  function getSavedWords() {
    var list = storageGet(STORAGE_KEYS.words, []);
    if (!Array.isArray(list)) return [];
    return list.filter(function (w) {
      return w && typeof w === 'object' && w.id && w.better;
    });
  }

  function wordId(w) {
    return (String(w.original || '') + '|' + String(w.better || '')).toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function isWordSaved(w) {
    var id = wordId(w);
    return getSavedWords().some(function (item) { return item.id === id; });
  }

  function addSavedWord(w) {
    var entry = {
      id: wordId(w),
      original: String(w.original || '').trim(),
      better: String(w.better || '').trim(),
      meaning: String(w.meaning || '').trim(),
      example: String(w.example || '').trim(),
      addedAt: Date.now()
    };
    if (!entry.original || !entry.better) return false;
    var list = getSavedWords();
    if (list.some(function (item) { return item.id === entry.id; })) return false;
    list.push(entry);
    var ok = storageSet(STORAGE_KEYS.words, list);
    renderMyWords();
    return ok;
  }

  function removeSavedWord(id) {
    var list = getSavedWords().filter(function (item) { return item.id !== id; });
    storageSet(STORAGE_KEYS.words, list);
    renderMyWords();
    refreshSaveButtons();
  }

  function renderMyWords() {
    var countEl = $('#my-words-count');
    var toggle = $('#my-words-toggle');
    var listEl = $('#my-words-list');
    var emptyEl = $('#my-words-empty');
    if (!countEl || !toggle || !listEl || !emptyEl) return;
    var words = getSavedWords();
    countEl.textContent = String(words.length);

    if (!words.length) {
      state.wordsOpen = false;
      toggle.hidden = true;
      toggle.textContent = 'Show';
      toggle.setAttribute('aria-expanded', 'false');
      listEl.hidden = true;
      listEl.innerHTML = '';
      emptyEl.hidden = false;
      return;
    }

    emptyEl.hidden = true;
    toggle.hidden = false;
    toggle.textContent = state.wordsOpen ? 'Hide' : 'Show';
    toggle.setAttribute('aria-expanded', state.wordsOpen ? 'true' : 'false');
    listEl.hidden = !state.wordsOpen;
    listEl.innerHTML = words.map(function (w) {
      return '<li class="my-word"><div class="wc-body">' +
        '<div class="wc-words"><span class="wc-orig">' + esc(w.original) + '</span>' +
        '<span class="wc-arrow" aria-hidden="true">→</span>' +
        '<span class="wc-better">' + esc(w.better) + '</span></div>' +
        (w.meaning ? '<p class="wc-meaning"><strong>Meaning:</strong> ' + esc(w.meaning) + '</p>' : '') +
        (w.example ? '<p class="wc-example"><strong>Example:</strong> ' + esc(w.example) + '</p>' : '') +
        '</div><button type="button" class="btn-remove" data-action="remove-word" data-id="' + esc(w.id) + '" aria-label="Remove ' + esc(w.better) + ' from My Words" title="Remove from My Words">✕</button></li>';
    }).join('');
  }

  function refreshSaveButtons() {
    $$('.btn-save[data-action="save-word"]').forEach(function (btn) {
      var section = btn.dataset.section;
      var idx = Number(btn.dataset.index);
      var st = feedbackState[section];
      var w = st && st.result && Array.isArray(st.result.word_coach) ? st.result.word_coach[idx] : null;
      if (!w) return;
      var saved = isWordSaved(w);
      btn.disabled = saved;
      btn.classList.toggle('saved', saved);
      btn.textContent = saved ? '✓ Saved' : 'Save';
    });
  }

  /* ------------------------------------------------------------------ */
  /* Daily Challenge                                                     */
  /* ------------------------------------------------------------------ */

  function readChallengeCache() {
    var cache = storageGet(STORAGE_KEYS.daily, {});
    return cache && typeof cache === 'object' && !Array.isArray(cache) ? cache : {};
  }

  function pruneChallengeCache(cache, today) {
    var yesterdayPrefix = shiftDateStr(today, -1) + '|';
    var todayPrefix = today + '|';
    var out = {};
    Object.keys(cache).forEach(function (k) {
      if (k.indexOf(todayPrefix) === 0 || k.indexOf(yesterdayPrefix) === 0) out[k] = cache[k];
    });
    return out;
  }

  function renderChallengeLoading() {
    $('#challenge-body').innerHTML =
      '<div class="loading-box"><span class="spinner" aria-hidden="true"></span><span>Aaj ka challenge ban raha hai…</span></div>';
  }

  function renderChallengeError(message) {
    $('#challenge-body').innerHTML =
      '<div class="alert error" role="alert">Aaj ka challenge load nahi hua: ' + esc(message) + '</div>' +
      '<button type="button" class="btn btn-secondary" id="challenge-retry">🔄 Try again</button>';
  }

  function renderChallenge(challenge) {
    var cfg = EXAM_DATA[challenge.exam] || EXAM_DATA[state.exam];
    var kindLabel = challenge.kind === 'writing' ? 'Writing' : 'Speaking';
    var html = '<div class="challenge-meta">' +
      '<span class="pill">' + esc(cfg.label) + '</span>' +
      '<span class="pill soft">' + esc(kindLabel) + (challenge.label ? ' · ' + esc(challenge.label) : '') + '</span>' +
      (challenge.done ? '<span class="done-pill">✅ Done today</span>' : '') +
      '</div>';
    if (challenge.title) html += '<p class="challenge-title">' + esc(challenge.title) + '</p>';
    html += '<p class="challenge-prompt">' + esc(challenge.prompt) + '</p>';
    html += '<div class="translate-row">' +
      '<button type="button" class="translate-btn" id="challenge-translate-btn" data-translate-section="challenge" aria-expanded="false" aria-controls="challenge-translation">🇮🇳 Translate to Hindi</button>' +
      '</div>' +
      '<div class="translation-panel" id="challenge-translation" aria-live="polite" hidden></div>';
    if (challenge.tip) html += '<p class="challenge-tip">💡 ' + esc(challenge.tip) + '</p>';
    html += '<button type="button" class="btn btn-primary" id="challenge-start">▶ Start challenge</button>';
    $('#challenge-body').innerHTML = html;
    updateTranslationUI('challenge');
  }

  /** Load today's cached challenge for the current exam, or ask the AI for a new one. */
  function loadDailyChallenge() {
    var exam = state.exam;
    var today = todayStr();
    var key = today + '|' + exam;
    var cache = readChallengeCache();
    var cached = cache[key];
    if (cached && cached.prompt && cached.date === today && cached.exam === exam) {
      state.challenge = cached;
      renderChallenge(cached);
      return;
    }

    state.challenge = null;
    var seq = ++state.challengeSeq;
    invalidateTranslation('challenge');
    renderChallengeLoading();

    callAI({ section: 'challenge', exam: exam, date: today }).then(function (result) {
      if (seq !== state.challengeSeq || state.exam !== exam) return;
      var prompt = String(result.prompt || '').trim();
      if (!prompt) throw new Error('AI ne aaj ka challenge nahi bheja. Please try again.');
      var challenge = {
        exam: exam,
        date: today,
        kind: result.kind === 'speaking' ? 'speaking' : 'writing',
        task: String(result.task || ''),
        label: String(result.label || ''),
        title: String(result.title || ''),
        prompt: prompt,
        tip: String(result.tip || ''),
        done: false
      };
      var fresh = pruneChallengeCache(readChallengeCache(), today);
      fresh[key] = challenge;
      storageSet(STORAGE_KEYS.daily, fresh);
      state.challenge = challenge;
      renderChallenge(challenge);
    }).catch(function (err) {
      if (seq !== state.challengeSeq || state.exam !== exam) return;
      renderChallengeError((err && err.message) ? err.message : 'Something went wrong.');
    });
  }

  /** Mark today's challenge as done when the student submits matching writing/speaking practice. */
  function markChallengeDone(section, exam, task, prompt) {
    var today = todayStr();
    var key = today + '|' + exam;
    var cache = readChallengeCache();
    var ch = cache[key];
    if (!ch || ch.done) return;
    if (ch.kind !== section || ch.task !== task) return;
    if (String(ch.prompt || '').trim() !== String(prompt || '').trim()) return;
    ch.done = true;
    cache[key] = ch;
    storageSet(STORAGE_KEYS.daily, cache);
    if (state.challenge && state.challenge.exam === exam && state.challenge.date === today) {
      state.challenge.done = true;
      renderChallenge(state.challenge);
    }
  }

  function scrollToPanel(panelEl) {
    if (!panelEl) return;
    try {
      if (typeof panelEl.scrollIntoView === 'function') {
        panelEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } catch (_) { /* ignore */ }
  }

  function focusQuietly(el) {
    if (!el) return;
    try {
      el.focus({ preventScroll: true });
    } catch (_) {
      try { el.focus(); } catch (__) { /* ignore */ }
    }
  }

  function startChallenge() {
    var ch = state.challenge;
    if (!ch || !ch.prompt) return;
    var exam = state.exam;
    if (ch.exam && ch.exam !== exam) return;
    var cfg = EXAM_DATA[exam];

    if (ch.kind === 'writing') {
      if (!cfg.writingTasks.some(function (t) { return t.value === ch.task; })) return;
      if (!confirmReplaceWritingQuestion()) return;
      activateTab('writing');
      $('#writing-task').value = ch.task;
      syncWritingTask();
      // Cancel any question request that is still in flight and reset its button/status.
      state.writingQuestionSeq += 1;
      setBusy($('#writing-new'), false);
      var qStatus = $('#writing-question-status');
      qStatus.textContent = '';
      qStatus.classList.remove('is-loading');
      setError($('#writing-question-error'), '');
      clearWritingFeedback();
      $('#writing-prompt').value = ch.prompt;
      $('#writing-answer').value = '';
      updateCount('#writing-answer', '#writing-count');
      invalidateTranslation('writing');
      persistWritingProgress();
      scrollToPanel($('#panel-writing'));
      focusQuietly($('#writing-answer'));
      return;
    }

    if (!cfg.speakingTasks.some(function (t) { return t.value === ch.task; })) return;
    if ($('#speaking-answer').value.trim() && !window.confirm(
      'Aapne speaking ka answer likhna shuru kar diya hai. Challenge load karne par aapka answer clear ho jayega. Kya aap challenge start karna chahte hain?'
    )) {
      return;
    }
    activateTab('speaking');
    stopListening();
    $('#speaking-task').value = ch.task;
    state.questionIndex = -1;
    state.currentQuestion = ch.prompt;
    $('#speaking-question').textContent = ch.prompt;
    $('#speaking-answer').value = '';
    updateCount('#speaking-answer', '#speaking-count');
    clearSpeakingFeedback();
    invalidateTranslation('speaking');
    persistSpeakingProgress();
    scrollToPanel($('#panel-speaking'));
    focusQuietly($('#speaking-answer'));
  }

  function initDashboard() {
    $('#dashboard').addEventListener('click', function (e) {
      var target = e.target && e.target.closest ? e.target.closest('button') : null;
      if (!target) return;
      if (target.id === 'challenge-start') startChallenge();
      else if (target.id === 'challenge-retry') loadDailyChallenge();
      else if (target.id === 'my-words-toggle') {
        state.wordsOpen = !state.wordsOpen;
        renderMyWords();
      } else if (target.dataset && target.dataset.action === 'remove-word') {
        removeSavedWord(target.dataset.id || '');
      }
    });
    renderStreak();
    renderMyWords();
  }

  /* ------------------------------------------------------------------ */
  /* Tabs                                                                */
  /* ------------------------------------------------------------------ */

  function activateTab(name) {
    if (name !== 'mock') stopMockListening();
    $$('.tab').forEach(function (t) {
      var active = t.dataset.tab === name;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', active ? 'true' : 'false');
      t.tabIndex = active ? 0 : -1;
    });
    $$('.panel').forEach(function (p) {
      var active = p.dataset.panel === name;
      p.classList.toggle('active', active);
      p.hidden = !active;
    });
  }

  function initTabs() {
    $$('.tab').forEach(function (t) {
      t.addEventListener('click', function () { activateTab(t.dataset.tab); });
    });
    $('.tabs').addEventListener('keydown', function (e) {
      var tabs = $$('.tab');
      var idx = tabs.indexOf(document.activeElement);
      if (idx === -1) return;
      var next = null;
      if (e.key === 'ArrowRight') next = (idx + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabs.length - 1;
      if (next === null) return;
      e.preventDefault();
      activateTab(tabs[next].dataset.tab);
      tabs[next].focus();
    });
  }

  /* ------------------------------------------------------------------ */
  /* Writing Check                                                       */
  /* ------------------------------------------------------------------ */

  function syncWritingTask() {
    var tasks = EXAM_DATA[state.exam].writingTasks;
    var current = tasks.filter(function (t) { return t.value === $('#writing-task').value; })[0] || tasks[0];
    $('#writing-guide').textContent = current.guide;
    state.writingTaskValue = $('#writing-task').value;
  }

  function clearWritingFeedback() {
    feedbackState.writing = null;
    var r = $('#writing-result');
    r.hidden = true;
    r.innerHTML = '';
    setError($('#writing-error'), '');
  }

  function hasWritingAnswer() {
    return $('#writing-answer').value.trim().length > 0;
  }

  function confirmReplaceWritingQuestion() {
    if (!hasWritingAnswer()) return true;
    return window.confirm(
      'Aapne answer likhna shuru kar diya hai. Naya sawaal load karne par aapka answer clear ho jayega. Kya aap naya sawaal lena chahte hain?'
    );
  }

  /** Ask the AI (via /api/generate, section "question") for a fresh writing question. */
  function loadWritingQuestion(options) {
    var opts = options || {};
    var resultEl = $('#writing-result');
    var qErrEl = $('#writing-question-error');
    var statusEl = $('#writing-question-status');
    var promptEl = $('#writing-prompt');
    var answerEl = $('#writing-answer');
    var btn = $('#writing-new');

    setError($('#writing-error'), '');
    setError(qErrEl, '');
    storageRemove(STORAGE_KEYS.writing);
    invalidateTranslation('writing');
    statusEl.textContent = 'Naya sawaal ban raha hai…';
    statusEl.classList.add('is-loading');
    setBusy(btn, true, 'Sawaal ban raha hai…');

    var payload = {
      section: 'question',
      exam: state.exam,
      task: $('#writing-task').value,
      avoid: state.recentWritingQuestions.slice(-8)
    };
    var seq = ++state.writingQuestionSeq;

    callAI(payload).then(function (result) {
      if (seq !== state.writingQuestionSeq) return;
      var question = String(result.question || '').trim();
      if (!question) throw new Error('AI ne koi sawaal nahi bheja. Please try again.');
      promptEl.value = question;
      state.recentWritingQuestions.push(question);
      if (state.recentWritingQuestions.length > 8) state.recentWritingQuestions.shift();
      if (opts.clearAnswer) {
        answerEl.value = '';
        updateCount('#writing-answer', '#writing-count');
      }
      feedbackState.writing = null;
      resultEl.hidden = true;
      resultEl.innerHTML = '';
      statusEl.textContent = '';
      statusEl.classList.remove('is-loading');
      setError(qErrEl, '');
      updateTranslationUI('writing');
      persistWritingProgress();
    }).catch(function (err) {
      if (seq !== state.writingQuestionSeq) return;
      statusEl.textContent = '';
      statusEl.classList.remove('is-loading');
      var reason = (err && err.message) ? err.message : 'Something went wrong.';
      setError(qErrEl, 'Naya sawaal load nahi hua: ' + reason + " Dobara try karne ke liye 'Naya Sawaal' dabayein.");
    }).finally(function () {
      if (seq === state.writingQuestionSeq) setBusy(btn, false);
    });
  }

  function initWriting() {
    $('#writing-task').addEventListener('change', function () {
      if (!confirmReplaceWritingQuestion()) {
        $('#writing-task').value = state.writingTaskValue;
        return;
      }
      syncWritingTask();
      clearWritingFeedback();
      loadWritingQuestion({ clearAnswer: true });
    });
    $('#writing-prompt').addEventListener('input', function () {
      invalidateTranslation('writing');
      persistWritingProgress();
    });
    $('#writing-answer').addEventListener('input', function () {
      updateCount('#writing-answer', '#writing-count');
      persistWritingProgress();
    });
    $('#writing-new').addEventListener('click', function () {
      if (!confirmReplaceWritingQuestion()) return;
      clearWritingFeedback();
      loadWritingQuestion({ clearAnswer: true });
    });

    $('#writing-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var errEl = $('#writing-error');
      var resultEl = $('#writing-result');
      var btn = $('#writing-submit');
      setError(errEl, '');

      var payload = {
        section: 'writing',
        exam: state.exam,
        task: $('#writing-task').value,
        prompt: $('#writing-prompt').value.trim(),
        answer: $('#writing-answer').value.trim()
      };
      var words = countWords(payload.answer);

      if (payload.prompt.length < 10) {
        setError(errEl, "Please add the question or task prompt first (or tap 'Naya Sawaal').");
        $('#writing-prompt').focus();
        return;
      }
      if (!payload.answer) {
        setError(errEl, 'Please write or paste your answer first.');
        $('#writing-answer').focus();
        return;
      }
      if (words < 10) {
        setError(errEl, 'Your answer is too short to evaluate. Write at least 10 words.');
        $('#writing-answer').focus();
        return;
      }

      var exam = state.exam;
      setBusy(btn, true, 'Checking your writing…');
      showLoading(resultEl, 'Reading your answer and estimating your score…');

      callAI(payload).then(function (result) {
        if (state.exam !== exam) return;
        showFeedback('writing', exam, result);
        recordPractice();
        markChallengeDone('writing', exam, payload.task, payload.prompt);
      }).catch(function (err) {
        if (state.exam !== exam) return;
        feedbackState.writing = null;
        showError(resultEl, err.message || 'Something went wrong. Please try again.', 'writing');
      }).finally(function () {
        setBusy(btn, false);
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Speaking Practice                                                   */
  /* ------------------------------------------------------------------ */

  function pickSpeakingQuestion() {
    var bank = EXAM_DATA[state.exam].speakingQuestions[$('#speaking-task').value] || [];
    if (!bank.length) {
      state.currentQuestion = '';
      $('#speaking-question').textContent = 'No practice question available for this task.';
      invalidateTranslation('speaking');
      persistSpeakingProgress();
      return;
    }
    var idx = Math.floor(Math.random() * bank.length);
    if (bank.length > 1 && idx === state.questionIndex) {
      idx = (idx + 1) % bank.length;
    }
    state.questionIndex = idx;
    state.currentQuestion = bank[idx];
    $('#speaking-question').textContent = state.currentQuestion;
    invalidateTranslation('speaking');
    persistSpeakingProgress();
  }

  function clearSpeakingFeedback() {
    feedbackState.speaking = null;
    var r = $('#speaking-result');
    r.hidden = true;
    r.innerHTML = '';
    setError($('#speaking-error'), '');
  }

  function onSpeakingTaskChange() {
    stopListening();
    clearSpeakingFeedback();
    $('#speaking-answer').value = '';
    updateCount('#speaking-answer', '#speaking-count');
    state.questionIndex = -1;
    pickSpeakingQuestion();
  }

  function stopListening() {
    state.ignoreTranscript = true;
    if (state.recognition && state.listening) {
      try { state.recognition.stop(); } catch (_) { /* ignore */ }
    }
  }

  function initSpeech() {
    var SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    var micBtn = $('#speaking-mic');
    var statusEl = $('#speaking-mic-status');
    var answerEl = $('#speaking-answer');

    if (!SpeechRecognition) {
      micBtn.hidden = true;
      statusEl.textContent = "Voice input isn't supported in this browser — type your answer below.";
      return;
    }

    var recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.continuous = true;
    recognition.interimResults = true;
    state.recognition = recognition;
    micBtn.hidden = false;
    statusEl.textContent = 'Tap Speak to answer with your voice, or type below.';

    recognition.onstart = function () {
      state.listening = true;
      state.ignoreTranscript = false;
      state.speechError = '';
      state.baseText = answerEl.value.trim();
      state.committed = '';
      micBtn.classList.add('listening');
      micBtn.setAttribute('aria-pressed', 'true');
      micBtn.textContent = '⏹ Stop';
      statusEl.textContent = 'Listening… speak now.';
    };

    recognition.onresult = function (event) {
      if (state.ignoreTranscript) return;
      var finalText = '';
      var interim = '';
      for (var i = event.resultIndex; i < event.results.length; i++) {
        var transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalText += transcript;
        else interim += transcript;
      }
      if (finalText.trim()) {
        state.committed += (state.committed ? ' ' : '') + finalText.trim();
      }
      var pieces = [state.baseText, state.committed, interim.trim()].filter(Boolean);
      answerEl.value = pieces.join(' ');
      updateCount('#speaking-answer', '#speaking-count');
      persistSpeakingProgress();
    };

    recognition.onerror = function (event) {
      var messages = {
        'not-allowed': 'Microphone access was blocked. Allow microphone permission or type your answer instead.',
        'service-not-allowed': 'Voice input was blocked by the browser. Please type your answer instead.',
        'no-speech': 'No speech was detected. Tap Speak and try again, or type your answer.',
        'audio-capture': 'No microphone was found. Plug one in or type your answer instead.',
        'network': 'Voice input needs an internet connection. You can type your answer instead.',
        'aborted': ''
      };
      var msg = messages[event.error] !== undefined
        ? messages[event.error]
        : 'Voice input stopped unexpectedly. You can type your answer instead.';
      state.speechError = msg;
      if (msg) statusEl.textContent = msg;
    };

    recognition.onend = function () {
      state.listening = false;
      micBtn.classList.remove('listening');
      micBtn.setAttribute('aria-pressed', 'false');
      micBtn.textContent = '🎤 Speak';
      if (state.speechError) {
        state.speechError = '';
      } else if (!state.ignoreTranscript) {
        statusEl.textContent = 'Voice input stopped. Tap Speak to add more, or edit the text above.';
      }
    };

    micBtn.addEventListener('click', function () {
      if (state.listening) {
        stopListening();
        statusEl.textContent = 'Stopped. Tap Speak to add more, or edit the text above.';
        return;
      }
      statusEl.textContent = 'Starting microphone…';
      try {
        recognition.start();
      } catch (_) {
        statusEl.textContent = 'Voice input is already starting — please wait a moment.';
      }
    });
  }

  function speakCurrentQuestion() {
    var statusEl = $('#speaking-mic-status');
    if (!('speechSynthesis' in window) || !state.currentQuestion) {
      statusEl.textContent = "Read aloud isn't available in this browser.";
      return;
    }
    window.speechSynthesis.cancel();
    var utter = new SpeechSynthesisUtterance(state.currentQuestion.replace(/•\s*/g, ' '));
    utter.lang = 'en-US';
    utter.rate = 0.95;
    window.speechSynthesis.speak(utter);
  }

  function initSpeaking() {
    $('#speaking-task').addEventListener('change', onSpeakingTaskChange);
    $('#speaking-new').addEventListener('click', function () {
      stopListening();
      $('#speaking-answer').value = '';
      updateCount('#speaking-answer', '#speaking-count');
      clearSpeakingFeedback();
      pickSpeakingQuestion();
    });
    $('#speaking-read').addEventListener('click', speakCurrentQuestion);
    $('#speaking-answer').addEventListener('input', function () {
      updateCount('#speaking-answer', '#speaking-count');
      persistSpeakingProgress();
    });

    $('#speaking-form').addEventListener('submit', function (e) {
      e.preventDefault();
      stopListening();
      var errEl = $('#speaking-error');
      var resultEl = $('#speaking-result');
      var btn = $('#speaking-submit');
      setError(errEl, '');

      var payload = {
        section: 'speaking',
        exam: state.exam,
        task: $('#speaking-task').value,
        prompt: state.currentQuestion,
        answer: $('#speaking-answer').value.trim()
      };

      if (!payload.prompt) {
        setError(errEl, 'Pick a practice question first.');
        return;
      }
      if (countWords(payload.answer) < 3) {
        setError(errEl, 'Speak or type your answer first (at least a few words).');
        $('#speaking-answer').focus();
        return;
      }

      var exam = state.exam;
      setBusy(btn, true, 'Reviewing your answer…');
      showLoading(resultEl, 'Reviewing your answer and preparing feedback…');

      callAI(payload).then(function (result) {
        if (state.exam !== exam) return;
        showFeedback('speaking', exam, result);
        recordPractice();
        markChallengeDone('speaking', exam, payload.task, payload.prompt);
      }).catch(function (err) {
        if (state.exam !== exam) return;
        feedbackState.speaking = null;
        showError(resultEl, err.message || 'Something went wrong. Please try again.', 'speaking');
      }).finally(function () {
        setBusy(btn, false);
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Study Planner                                                       */
  /* ------------------------------------------------------------------ */

  function toInputDate(d) {
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function daysUntil(dateStr) {
    if (!dateStr) return null;
    var parts = dateStr.split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return null;
    var examDate = new Date(parts[0], parts[1] - 1, parts[2]);
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((examDate - today) / 86400000);
  }

  function clearPlannerFeedback() {
    plannerState.result = null;
    var r = $('#planner-result');
    r.hidden = true;
    r.innerHTML = '';
    setError($('#planner-error'), '');
  }

  function initPlanner() {
    var dateEl = $('#plan-date');
    var now = new Date();
    var tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    var inFourWeeks = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 28);
    dateEl.min = toInputDate(tomorrow);
    dateEl.value = toInputDate(inFourWeeks);
    dateEl.max = toInputDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 180));

    $('#planner-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var errEl = $('#planner-error');
      var resultEl = $('#planner-result');
      var btn = $('#planner-submit');
      setError(errEl, '');

      var daysLeft = daysUntil(dateEl.value);
      var weakAreas = $$('#planner-form input[name="weak"]:checked').map(function (cb) { return cb.value; });

      if (daysLeft === null) {
        setError(errEl, 'Please choose your exam date.');
        dateEl.focus();
        return;
      }
      if (daysLeft < 1) {
        setError(errEl, 'Exam date must be in the future. Pick a date from tomorrow onwards.');
        dateEl.focus();
        return;
      }
      if (daysLeft > 180) {
        setError(errEl, 'Please choose an exam date within the next 180 days (about 6 months).');
        dateEl.focus();
        return;
      }

      var payload = {
        section: 'planner',
        exam: state.exam,
        level: $('#plan-level').value,
        target: $('#plan-target').value,
        daysLeft: daysLeft,
        hoursPerDay: Number($('#plan-hours').value),
        daysPerWeek: Number($('#plan-days').value),
        weakAreas: weakAreas
      };

      var exam = state.exam;
      plannerState.result = null;
      persistPlannerProgress();
      setBusy(btn, true, 'Building your study plan…');
      showLoading(resultEl, 'Planning your weeks around your exam date…');

      callAI(payload).then(function (result) {
        if (state.exam !== exam) return;
        plannerState.result = result;
        resultEl.innerHTML = renderPlanResult(result);
        persistPlannerProgress();
        recordPractice();
      }).catch(function (err) {
        if (state.exam !== exam) return;
        showError(resultEl, err.message || 'Something went wrong. Please try again.', 'planner');
      }).finally(function () {
        setBusy(btn, false);
      });
    });

    $('#planner-form').addEventListener('change', function () {
      persistPlannerProgress();
    });
    $('#plan-date').addEventListener('input', function () {
      persistPlannerProgress();
    });
  }

  /* ------------------------------------------------------------------ */
  /* Mock Test (1 Writing + 1 Speaking, timers, auto-submit, report)     */
  /* ------------------------------------------------------------------ */

  function mockPlanFor(exam) {
    return MOCK_PLAN[exam] || MOCK_PLAN.ielts;
  }

  function mockStepSeconds(exam, step) {
    var plan = mockPlanFor(exam);
    return (step === 0 ? plan.writing : plan.speaking).seconds;
  }

  function formatMockTime(ms) {
    var totalSecs = Math.max(0, Math.ceil(ms / 1000));
    var mm = Math.floor(totalSecs / 60);
    var ss = totalSecs % 60;
    return mm + ':' + (ss < 10 ? '0' : '') + ss;
  }

  function clearMockTimer() {
    var m = state.mock;
    if (m && m.timerId !== null) {
      clearInterval(m.timerId);
      m.timerId = null;
    }
  }

  function updateMockTimer() {
    var m = state.mock;
    var remaining = Math.max(0, m.endsAt - Date.now());
    var textEl = $('#mock-timer-text');
    var barEl = $('#mock-timer-bar');
    var timerEl = $('#mock-timer');
    if (textEl) textEl.textContent = formatMockTime(remaining);
    if (barEl) {
      var total = m.stepSeconds * 1000;
      var pct = total > 0 ? Math.max(0, Math.min(100, (remaining / total) * 100)) : 0;
      barEl.style.width = pct + '%';
    }
    if (timerEl) timerEl.classList.toggle('is-low', remaining <= 60000);
    return remaining;
  }

  function startMockTimer() {
    var m = state.mock;
    clearMockTimer();
    m.timerId = setInterval(function () {
      if (m !== state.mock || m.phase !== 'running') {
        clearMockTimer();
        return;
      }
      var remaining = updateMockTimer();
      if (remaining <= 0) {
        clearMockTimer();
        submitMockStep(true);
      }
    }, 500);
    updateMockTimer();
  }

  function resetMockTest() {
    var prev = state.mock || blankMockState();
    clearMockTimer();
    stopMockListening();
    if (prev.recognition && typeof prev.recognition.abort === 'function') {
      try { prev.recognition.abort(); } catch (_) { /* ignore */ }
    }
    var next = blankMockState();
    next.seq = (prev.seq || 0) + 1;
    next.recognition = prev.recognition || null;
    state.mock = next;
  }

  function confirmLeaveMockTest() {
    var m = state.mock;
    if (!m || m.phase === 'idle') return true;
    return window.confirm('Mock test abhi active hai. Exam badalne par mock test reset ho jayega aur progress clear ho jayega. Kya aap exam badalna chahte hain?');
  }

  /* ----- Mock progress persistence ----- */

  function buildMockSnapshot() {
    var m = state.mock;
    if (!m) return null;
    var persistedPhases = ['running', 'evaluating', 'eval_error', 'report_loading', 'report_error', 'report', 'no_result'];
    if (persistedPhases.indexOf(m.phase) === -1) return null;
    if (m.phase === 'running') {
      var ta = $('#mock-answer');
      if (ta) m.answers[m.step === 0 ? 'writing' : 'speaking'] = ta.value;
    }
    return {
      v: 1,
      exam: m.exam || state.exam,
      phase: m.phase,
      step: m.step,
      questions: m.questions || null,
      answers: {
        writing: String(m.answers && m.answers.writing || ''),
        speaking: String(m.answers && m.answers.speaking || '')
      },
      wordCounts: {
        writing: Number(m.wordCounts && m.wordCounts.writing) || 0,
        speaking: Number(m.wordCounts && m.wordCounts.speaking) || 0
      },
      skipped: {
        writing: !!(m.skipped && m.skipped.writing),
        speaking: !!(m.skipped && m.skipped.speaking)
      },
      writingResult: m.writingResult || null,
      speakingResult: m.speakingResult || null,
      report: m.report || null,
      notice: typeof m.notice === 'string' ? m.notice : '',
      error: typeof m.error === 'string' ? m.error : '',
      evaluatingStep: m.evaluatingStep || '',
      autoTriggered: !!m.autoTriggered,
      endsAt: Number(m.endsAt) || 0,
      stepSeconds: Number(m.stepSeconds) || 0
    };
  }

  function saveMockProgress() {
    var snapshot = buildMockSnapshot();
    if (!snapshot) return;
    storageSet(STORAGE_KEYS.mock, snapshot);
  }

  function restoredMockQuestion(raw, fallbackLabel) {
    if (!raw || typeof raw !== 'object') return null;
    var prompt = String(raw.prompt || '').trim().slice(0, 4000);
    if (!prompt) return null;
    return {
      task: String(raw.task || '').slice(0, 24),
      label: String(raw.label || fallbackLabel || '').slice(0, 80),
      prompt: prompt
    };
  }

  function restoreMockProgress() {
    var saved = storageGet(STORAGE_KEYS.mock, null);
    if (!saved || typeof saved !== 'object' || saved.exam !== state.exam) return false;
    var phase = String(saved.phase || '');
    var allowed = ['running', 'evaluating', 'eval_error', 'report_loading', 'report_error', 'report', 'no_result'];
    if (allowed.indexOf(phase) === -1) return false;

    var q = null;
    if (saved.questions && typeof saved.questions === 'object') {
      var w = restoredMockQuestion(saved.questions.writing, 'Writing');
      var s = restoredMockQuestion(saved.questions.speaking, 'Speaking');
      if (w && s) q = { writing: w, speaking: s };
    }
    var needsQuestions = phase === 'running' || phase === 'evaluating' || phase === 'eval_error';
    if (needsQuestions && !q) return false;

    var writingResult = saved.writingResult && typeof saved.writingResult === 'object' ? saved.writingResult : null;
    var speakingResult = saved.speakingResult && typeof saved.speakingResult === 'object' ? saved.speakingResult : null;
    var hasResult = !!(writingResult || speakingResult);
    if ((phase === 'report_loading' || phase === 'report_error') && !hasResult) return false;
    if (phase === 'report' && (!hasResult || !saved.report || typeof saved.report !== 'object')) return false;

    var prev = state.mock || blankMockState();
    var restored = blankMockState();
    restored.seq = (prev.seq || 0) + 1;
    restored.recognition = prev.recognition || null;
    restored.exam = state.exam;
    restored.questions = q;
    restored.step = saved.step === 1 ? 1 : 0;
    restored.answers = {
      writing: String(saved.answers && saved.answers.writing || '').slice(0, 8000),
      speaking: String(saved.answers && saved.answers.speaking || '').slice(0, 6000)
    };
    restored.wordCounts = {
      writing: Math.max(0, Math.min(900, Math.floor(Number(saved.wordCounts && saved.wordCounts.writing) || 0))),
      speaking: Math.max(0, Math.floor(Number(saved.wordCounts && saved.wordCounts.speaking) || 0))
    };
    restored.skipped = {
      writing: !!(saved.skipped && saved.skipped.writing),
      speaking: !!(saved.skipped && saved.skipped.speaking)
    };
    restored.writingResult = writingResult;
    restored.speakingResult = speakingResult;
    restored.report = saved.report && typeof saved.report === 'object' ? saved.report : null;
    restored.notice = typeof saved.notice === 'string' ? saved.notice.slice(0, 500) : '';
    restored.error = typeof saved.error === 'string' ? saved.error.slice(0, 1000) : '';
    restored.evaluatingStep = saved.evaluatingStep === 'writing' || saved.evaluatingStep === 'speaking' ? saved.evaluatingStep : '';
    restored.autoTriggered = !!saved.autoTriggered;
    restored.stepSeconds = Math.max(1, Math.floor(Number(saved.stepSeconds) || 0)) || mockStepSeconds(state.exam, restored.step);
    restored.endsAt = Number(saved.endsAt) || 0;

    if (phase === 'evaluating') {
      restored.phase = 'eval_error';
      if (!restored.evaluatingStep) restored.evaluatingStep = restored.step === 0 ? 'writing' : 'speaking';
      restored.error = 'Page refresh hone ki wajah se evaluation ruk gayi. Neeche Try again dabao.';
    } else if (phase === 'report_loading') {
      restored.phase = 'report_error';
      restored.error = 'Page refresh hone ki wajah se report adhoora reh gaya. Neeche Try again dabao.';
    } else {
      restored.phase = phase;
    }

    if (restored.phase === 'running') {
      var now = Date.now();
      if (!restored.endsAt) restored.endsAt = now + restored.stepSeconds * 1000;
      var maxEndsAt = now + restored.stepSeconds * 1000;
      if (restored.endsAt > maxEndsAt) restored.endsAt = maxEndsAt;
      restored.remainingMs = Math.max(0, restored.endsAt - now);
      state.mock = restored;
      renderMock();
      if (restored.endsAt <= now) {
        updateMockTimer();
        submitMockStep(true);
      } else {
        startMockTimer();
      }
      saveMockProgress();
      return true;
    }

    state.mock = restored;
    renderMock();
    saveMockProgress();
    return true;
  }

  /* ----- Mock speaking mic (same fallback idea as Speaking Practice) ----- */

  function mockSpeechRecognitionCtor() {
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
  }

  function updateMockMicStatus(message) {
    var el = $('#mock-mic-status');
    if (el) el.textContent = message;
  }

  function setMockMicButton(listening) {
    var btn = $('#mock-mic');
    if (!btn) return;
    btn.classList.toggle('listening', !!listening);
    btn.setAttribute('aria-pressed', listening ? 'true' : 'false');
    btn.textContent = listening ? '⏹ Stop' : '🎤 Speak';
  }

  function stopMockListening() {
    var m = state.mock;
    if (!m) return;
    m.ignoreMockTranscript = true;
    var wasListening = !!(m.recognition && m.listening);
    if (wasListening) {
      try { m.recognition.stop(); } catch (_) { /* ignore */ }
    }
    m.listening = false;
    if (wasListening) {
      setMockMicButton(false);
      updateMockMicStatus('Voice input ruk gaya. Mic phir dabao ya neeche type karke likho.');
    }
  }

  function initMockSpeech() {
    var SR = mockSpeechRecognitionCtor();
    if (!SR) return null;
    var m0 = state.mock;
    if (m0.recognition) return m0.recognition;

    var recognition = new SR();
    recognition.lang = 'en-US';
    recognition.continuous = true;
    recognition.interimResults = true;
    m0.recognition = recognition;

    recognition.onstart = function () {
      var m = state.mock;
      m.listening = true;
      m.ignoreMockTranscript = false;
      m.speechError = '';
      m.baseText = String(m.answers.speaking || '').trim();
      m.committed = '';
      setMockMicButton(true);
      updateMockMicStatus('Listening… ab bolo. Mic dobara dabao to stop hoga.');
    };

    recognition.onresult = function (event) {
      var m = state.mock;
      if (m.ignoreMockTranscript || m.phase !== 'running' || m.step !== 1) return;
      var finalText = '';
      var interim = '';
      for (var i = event.resultIndex; i < event.results.length; i++) {
        var transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalText += transcript;
        else interim += transcript;
      }
      if (finalText.trim()) m.committed += (m.committed ? ' ' : '') + finalText.trim();
      var pieces = [m.baseText, m.committed, interim.trim()].filter(Boolean);
      m.answers.speaking = pieces.join(' ');
      var ta = $('#mock-answer');
      if (ta) ta.value = m.answers.speaking;
      updateMockCount();
      setError($('#mock-error'), '');
    };

    recognition.onerror = function (event) {
      var m = state.mock;
      var messages = {
        'not-allowed': 'Microphone permission nahi mili. Aap neeche type karke apna answer de sakte ho.',
        'service-not-allowed': 'Voice input browser ne block kar diya. Aap neeche type karke answer de sakte ho.',
        'no-speech': 'Koi awaaz nahi aayi. Mic phir se dabao ya neeche type karke answer do.',
        'audio-capture': 'Microphone nahi mila. Aap neeche type karke answer de sakte ho.',
        'network': 'Voice input ke liye internet chahiye. Aap neeche type kar sakte ho.',
        'aborted': ''
      };
      var msg = messages[event.error] !== undefined
        ? messages[event.error]
        : 'Voice input ruk gaya. Aap neeche type karke answer de sakte ho.';
      m.speechError = msg;
      if (msg) updateMockMicStatus(msg);
    };

    recognition.onend = function () {
      var m = state.mock;
      m.listening = false;
      setMockMicButton(false);
      if (m.speechError) {
        m.speechError = '';
      } else if (!m.ignoreMockTranscript) {
        updateMockMicStatus('Voice input ruk gaya. Mic phir dabao ya neeche type karke likho.');
      }
    };

    return recognition;
  }

  function toggleMockMic() {
    var m = state.mock;
    if (m.phase !== 'running' || m.step !== 1) return;
    if (m.listening) {
      m.ignoreMockTranscript = true;
      try { m.recognition.stop(); } catch (_) { /* ignore */ }
      m.listening = false;
      setMockMicButton(false);
      updateMockMicStatus('Voice input ruk gaya. Mic phir dabao ya neeche type karke likho.');
      return;
    }
    if (!m.recognition) initMockSpeech();
    if (!m.recognition) {
      updateMockMicStatus("Voice input is browser mein supported nahi hai — neeche type karke answer do.");
      return;
    }
    updateMockMicStatus('Mic on ho raha hai…');
    try {
      m.recognition.start();
    } catch (_) {
      updateMockMicStatus('Mic already start ho raha hai — ek second ruko ya neeche type karo.');
    }
  }

  /* ----- Mock rendering ----- */

  function mockIntroHtml() {
    var exam = state.exam;
    var plan = mockPlanFor(exam);
    var cfg = EXAM_DATA[exam];
    var scoreWord = exam === 'ielts' ? 'band' : 'score';
    return '<div class="mock-intro">' +
      '<p class="mock-exam-tag">' + esc(cfg.label) + ' · ' + esc(plan.title) + '</p>' +
      '<div class="mock-format">' +
        '<div class="mock-format-card"><span class="mock-format-icon" aria-hidden="true">✍️</span><div>' +
          '<strong>Section 1 · Writing</strong><p>' + esc(plan.writing.label) + '</p>' +
          '<span class="mock-format-time">⏱️ ' + esc(plan.writing.timeLabel) + ' · ' + esc(plan.writing.guide) + '</span>' +
        '</div></div>' +
        '<div class="mock-format-card"><span class="mock-format-icon" aria-hidden="true">🎤</span><div>' +
          '<strong>Section 2 · Speaking</strong><p>' + esc(plan.speaking.label) + '</p>' +
          '<span class="mock-format-time">⏱️ ' + esc(plan.speaking.timeLabel) + ' · ' + esc(plan.speaking.guide) + '</span>' +
        '</div></div>' +
      '</div>' +
      '<ul class="mock-rules">' +
        '<li>⏰ Har section ka apna timer hai. Time khatam hote hi answer apne aap submit ho jayega.</li>' +
        '<li>📝 Writing type karke do; Speaking mic se bol sakte ho ya type kar sakte ho.</li>' +
        '<li>📊 End mein report card: estimated ' + esc(scoreWord) + ', strong points, weak points aur agle 7 din ka plan.</li>' +
      '</ul>' +
      '<button type="button" class="btn btn-primary" id="mock-start">▶ Mock test shuru karo</button>' +
    '</div>';
  }

  function mockTimerHtml() {
    var m = state.mock;
    var total = m.stepSeconds * 1000;
    var pct = total > 0 ? Math.max(0, Math.min(100, (m.remainingMs / total) * 100)) : 100;
    return '<div class="mock-top">' +
        '<span class="question-tag">Section ' + (m.step + 1) + ' of 2 · ' + (m.step === 0 ? 'Writing' : 'Speaking') + '</span>' +
        '<div class="mock-timer" id="mock-timer" role="timer" aria-label="Time remaining"><span aria-hidden="true">⏱️</span> <span class="mock-timer-label">Time bacha:</span> <strong id="mock-timer-text">' + esc(formatMockTime(m.remainingMs)) + '</strong></div>' +
      '</div>' +
      '<div class="mock-timer-track" aria-hidden="true"><div class="mock-timer-bar" id="mock-timer-bar" style="width:' + pct.toFixed(1) + '%"></div></div>';
  }

  function mockStepHtml() {
    var m = state.mock;
    var exam = state.exam;
    var plan = mockPlanFor(exam);
    var isWriting = m.step === 0;
    var skill = isWriting ? 'writing' : 'speaking';
    var fallback = isWriting ? plan.writing : plan.speaking;
    var q = m.questions && m.questions[skill] ? m.questions[skill] : { label: fallback.label, prompt: '' };
    var guide = fallback.guide;
    var count = countWords(m.answers[skill] || '');
    var html = mockTimerHtml();

    if (m.notice) html += '<div class="mock-notice" id="mock-notice" role="status">' + esc(m.notice) + '</div>';

    html += '<div class="question-card">' +
        '<div class="question-head"><span class="question-tag">' + esc(q.label || 'Practice question') + '</span>' +
        '<span class="meta">' + (isWriting ? 'Typed answer' : 'Voice or typed') + '</span></div>' +
        '<p class="question-text" id="mock-question">' + esc(q.prompt || '') + '</p>' +
        '<div class="translate-row">' +
          '<button type="button" class="translate-btn" id="mock-translate-btn" data-translate-section="mock" aria-expanded="false" aria-controls="mock-translation">🇮🇳 Translate to Hindi</button>' +
        '</div>' +
        '<div class="translation-panel" id="mock-translation" aria-live="polite" hidden></div>' +
      '</div>' +
      '<div class="field">' +
        '<div class="label-row"><label for="mock-answer">Your ' + (isWriting ? 'writing' : 'speaking') + ' answer</label>' +
        '<span class="meta"><span id="mock-count">' + count + (count === 1 ? ' word' : ' words') + '</span> · ' + esc(guide) + '</span></div>';

    if (!isWriting) {
      var srAvailable = !!mockSpeechRecognitionCtor();
      html += '<div class="mic-row">' +
        (srAvailable ? '<button type="button" class="btn btn-mic" id="mock-mic" aria-pressed="false">🎤 Speak</button>' : '') +
        '<span class="mic-status" id="mock-mic-status" role="status">' +
          (srAvailable ? 'Mic dabao aur bolo, ya neeche type karo.' : "Voice input is browser mein supported nahi hai — neeche type karke answer do.") +
        '</span></div>';
    }

    html += '<textarea id="mock-answer" rows="' + (isWriting ? '10' : '6') + '" maxlength="' + (isWriting ? '8000' : '6000') + '" placeholder="' +
        esc(isWriting ? 'Type your answer here…' : 'Speak and your words will appear here, or type your answer…') + '">' +
        esc(m.answers[skill] || '') + '</textarea>' +
      '</div>' +
      '<p class="form-error mock-error" id="mock-error" role="alert" hidden></p>' +
      '<button type="button" class="btn btn-primary" id="mock-submit">' +
        (isWriting ? '✅ Submit writing & next section →' : '✅ Submit speaking & see report card →') +
      '</button>' +
      '<p class="mock-timer-note">⏰ Time khatam hote hi aapka answer apne aap submit ho jayega' + (isWriting ? '' : ' aur test khatam ho jayega') + '.</p>';
    return html;
  }

  function mockReportHtml() {
    var m = state.mock;
    var exam = state.exam;
    var r = m.report || {};
    var isIelts = exam === 'ielts';
    var scoreWord = isIelts ? 'band' : 'score';
    var strong = Array.isArray(r.strong_points) ? r.strong_points : [];
    var weak = Array.isArray(r.weak_points) ? r.weak_points : [];
    var plan = Array.isArray(r.plan_7_days) ? r.plan_7_days : [];
    var tips = Array.isArray(r.tips) ? r.tips : [];

    var html = '<div class="result-head mock-report-head">' +
      scoreBadgeHtml(r.overall, 'Estimated ' + scoreWord, exam) +
      '<div class="result-head-text"><p class="hinglish-tag">Mock Test Report Card</p><p class="result-summary">' + esc(r.summary || '') + '</p></div>' +
      '</div>';

    html += '<div class="mock-parts">' +
      ['writing', 'speaking'].map(function (skill) {
        var res = m[skill + 'Result'];
        var q = m.questions && m.questions[skill];
        var name = skill === 'writing' ? 'Writing' : 'Speaking';
        var head = '<span class="mock-part-tag">' + esc(name) + (q && q.label ? ' · ' + esc(q.label) : '') + '</span>';
        if (res) {
          return '<div class="mock-part">' + head + '<strong>' + esc(res.overall || '—') + '</strong>' +
            '<small>Estimated ' + scoreWord + (m.wordCounts[skill] ? ' · ' + m.wordCounts[skill] + ' words' : '') + '</small></div>';
        }
        return '<div class="mock-part skipped">' + head + '<strong>Skipped</strong><small>Not attempted — score nahi diya</small></div>';
      }).join('') +
    '</div>';

    var skippedNames = [];
    if (!m.writingResult) skippedNames.push('Writing');
    if (!m.speakingResult) skippedNames.push('Speaking');
    if (skippedNames.length) {
      html += '<p class="mock-skip-note">ℹ️ ' + esc(skippedNames.join(' aur ')) + ' section attempt nahi hua, isliye overall estimate sirf answered section par based hai.</p>';
    }

    if (strong.length || weak.length) {
      html += '<div class="feedback-grid mock-swot">';
      if (strong.length) html += '<div class="feedback-box good"><h4>💪 Strong points</h4>' + listHtml(strong) + '</div>';
      if (weak.length) html += '<div class="feedback-box improve"><h4>🎯 Weak points</h4>' + listHtml(weak) + '</div>';
      html += '</div>';
    }

    if (plan.length) {
      html += '<div class="plan-block mock-plan-block"><h4>🗓️ Agle 7 din ka plan</h4><div class="day-grid mock-plan">' +
        plan.map(function (d, i) {
          return '<div class="day-card mock-day"><h5>' + esc(d.day || ('Day ' + (i + 1))) + '</h5>' +
            '<p class="day-focus">' + esc(d.focus || '') + '</p>' + listHtml(d.tasks) + '</div>';
        }).join('') +
      '</div></div>';
    }

    if (tips.length) {
      html += '<div class="tip-box"><h4>💡 Quick tips</h4>' + listHtml(tips) + '</div>';
    }

    html += '<p class="mock-disclaimer">Ye estimate hai, official score nahi. Har din thoda practice karke apna score improve karo.</p>' +
      '<button type="button" class="btn btn-primary" id="mock-restart">🔄 Dobara mock test do</button>';
    return html;
  }

  function renderMock() {
    var body = $('#mock-body');
    if (!body) return;
    var m = state.mock;
    var html = '';

    if (m.phase === 'idle') {
      html = mockIntroHtml();
    } else if (m.phase === 'loading_questions') {
      html = '<div class="loading-box" role="status"><span class="spinner" aria-hidden="true"></span><span>Aapke mock test ke sawaal ban rahe hain… (thoda time lag sakta hai)</span></div>';
    } else if (m.phase === 'questions_error' || m.phase === 'eval_error' || m.phase === 'report_error') {
      var msg;
      var retryId;
      var extraBtn = '';
      if (m.phase === 'questions_error') {
        msg = 'Mock test ke sawaal load nahi hue: ' + (m.error || 'Something went wrong.');
        retryId = 'mock-retry-questions';
      } else if (m.phase === 'eval_error') {
        var evalStepName = m.evaluatingStep === 'writing' ? 'Writing' : 'Speaking';
        msg = evalStepName + ' ka answer check nahi hua: ' + (m.error || 'Something went wrong.');
        retryId = 'mock-retry-eval';
        extraBtn = '<button type="button" class="btn btn-secondary" id="mock-skip-eval">Skip karke aage badho →</button>';
      } else {
        msg = 'Report card load nahi hua: ' + (m.error || 'Something went wrong.');
        retryId = 'mock-retry-report';
        extraBtn = '<button type="button" class="btn btn-secondary" id="mock-restart">🔄 Naya mock test shuru karo</button>';
      }
      html = '<div class="alert error" role="alert">' + esc(msg) + '</div>' +
        '<div class="mock-error-actions">' +
          '<button type="button" class="btn btn-primary" id="' + retryId + '">🔄 Try again</button>' +
          extraBtn +
        '</div>';
    } else if (m.phase === 'running') {
      html = mockStepHtml();
    } else if (m.phase === 'evaluating') {
      var loadingStepName = m.evaluatingStep === 'writing' ? 'Writing' : 'Speaking';
      var nextNote = m.evaluatingStep === 'writing' ? 'Iske baad Speaking section aayega.' : 'Iske baad report card banega.';
      html = '<div class="loading-box" role="status"><span class="spinner" aria-hidden="true"></span><span>' + loadingStepName + ' ka answer check ho raha hai… ' + nextNote + '</span></div>';
    } else if (m.phase === 'report_loading') {
      html = '<div class="loading-box" role="status"><span class="spinner" aria-hidden="true"></span><span>Report card ban raha hai — score, strong points, weak points aur 7 din ka plan…</span></div>';
    } else if (m.phase === 'report') {
      html = mockReportHtml();
    } else if (m.phase === 'no_result') {
      html = '<div class="alert error" role="alert">Dono sections skip ho gaye kyunki time khatam hone tak koi answer nahi mila, isliye report card nahi ban paya. Ek baar phir try karo aur answer zaroor likho ya bolo!</div>' +
        '<button type="button" class="btn btn-primary" id="mock-restart">▶ Naya mock test shuru karo</button>';
    } else {
      html = mockIntroHtml();
    }
    body.innerHTML = html;
    updateTranslationUI('mock');
  }

  /* ----- Mock flow ----- */

  function startMockTest() {
    var exam = state.exam;
    storageRemove(STORAGE_KEYS.mock);
    invalidateTranslation('mock');
    resetMockTest();
    var m = state.mock;
    m.exam = exam;
    m.phase = 'loading_questions';
    m.notice = '';
    renderMock();
    var seq = m.seq;

    callAI({ section: 'mock_questions', exam: exam }).then(function (result) {
      if (state.mock !== m || m.seq !== seq) return;
      var w = result && result.writing;
      var s = result && result.speaking;
      if (!w || !s || !String(w.prompt || '').trim() || !String(s.prompt || '').trim()) {
        throw new Error('AI ne mock test ke sawaal nahi bheje. Please try again.');
      }
      m.questions = {
        writing: { task: String(w.task || ''), label: String(w.label || ''), prompt: String(w.prompt).trim() },
        speaking: { task: String(s.task || ''), label: String(s.label || ''), prompt: String(s.prompt).trim() }
      };
      m.step = 0;
      startMockStep();
    }).catch(function (err) {
      if (state.mock !== m || m.seq !== seq) return;
      m.phase = 'questions_error';
      m.error = (err && err.message) ? err.message : 'Something went wrong.';
      storageRemove(STORAGE_KEYS.mock);
      renderMock();
    });
  }

  function startMockStep() {
    var m = state.mock;
    clearMockTimer();
    stopMockListening();
    m.phase = 'running';
    m.error = '';
    m.stepSeconds = mockStepSeconds(m.exam || state.exam, m.step);
    m.remainingMs = m.stepSeconds * 1000;
    m.endsAt = Date.now() + m.remainingMs;
    renderMock();
    startMockTimer();
    saveMockProgress();
  }

  function advanceAfterMockStep(step, auto) {
    var m = state.mock;
    if (step === 'writing') {
      m.step = 1;
      if (auto) {
        m.notice = m.skipped.writing
          ? '⏰ Writing ka time khatam ho gaya aur answer nahi mila — ye section skip ho gaya. Ab Speaking section aata hai.'
          : '⏰ Writing ka time khatam — aapka answer apne aap submit ho gaya. Ab Speaking section aata hai.';
      } else {
        m.notice = '';
      }
      startMockStep();
      return;
    }
    m.notice = '';
    if (!m.writingResult && !m.speakingResult) {
      m.phase = 'no_result';
      m.error = '';
      renderMock();
      saveMockProgress();
      return;
    }
    runMockReport();
  }

  function runMockEvaluation(step, answer, auto) {
    var m = state.mock;
    var seq = m.seq;
    var skill = step === 'speaking' ? 'speaking' : 'writing';
    m.evaluatingStep = skill;
    m.autoTriggered = !!auto;
    m.phase = 'evaluating';
    m.error = '';
    renderMock();
    saveMockProgress();
    var payload = {
      section: skill,
      exam: m.exam,
      task: m.questions[skill].task,
      prompt: m.questions[skill].prompt,
      answer: answer
    };
    callAI(payload).then(function (result) {
      if (state.mock !== m || m.seq !== seq) return;
      m[skill + 'Result'] = result;
      m.skipped[skill] = false;
      recordPractice();
      advanceAfterMockStep(skill, auto);
    }).catch(function (err) {
      if (state.mock !== m || m.seq !== seq) return;
      m.phase = 'eval_error';
      m.evaluatingStep = skill;
      m.error = (err && err.message) ? err.message : 'Something went wrong.';
      renderMock();
      saveMockProgress();
    });
  }

  function submitMockStep(auto) {
    var m = state.mock;
    if (m.phase !== 'running') return;
    var step = m.step === 0 ? 'writing' : 'speaking';
    var ta = $('#mock-answer');
    if (ta) m.answers[step] = ta.value;
    var answer = String(m.answers[step] || '').trim();
    var words = countWords(answer);
    var minWords = step === 'writing' ? 10 : 3;
    var tooLong = step === 'writing' && words > 900;

    if ($('#mock-error')) setError($('#mock-error'), '');

    if (!auto) {
      if (words < minWords) {
        setError($('#mock-error'), step === 'writing'
          ? 'Writing ka answer khali ya bohat chhota hai. Kam se kam 10 words likho, phir submit karo.'
          : 'Speaking ka answer khali ya bohat chhota hai. Kam se kam 3 words bolo ya type karo, phir submit karo.');
        if (ta) ta.focus();
        return;
      }
      if (tooLong) {
        setError($('#mock-error'), 'Writing answer 900 words se lamba hai. Thoda chhota karke submit karo.');
        if (ta) ta.focus();
        return;
      }
    }

    stopMockListening();
    clearMockTimer();
    m.answers[step] = answer;
    m.wordCounts[step] = words;

    if (words < minWords || tooLong) {
      m.skipped[step] = true;
      m[step + 'Result'] = null;
      advanceAfterMockStep(step, true);
      return;
    }
    runMockEvaluation(step, answer, auto);
  }

  function skipMockAfterError() {
    var m = state.mock;
    if (m.phase !== 'eval_error') return;
    var step = m.evaluatingStep === 'speaking' ? 'speaking' : 'writing';
    m.skipped[step] = true;
    m[step + 'Result'] = null;
    advanceAfterMockStep(step, false);
  }

  function retryMockEvaluation() {
    var m = state.mock;
    if (m.phase !== 'eval_error') return;
    var step = m.evaluatingStep === 'speaking' ? 'speaking' : 'writing';
    var answer = String(m.answers[step] || '').trim();
    var words = countWords(answer);
    if (words < (step === 'writing' ? 10 : 3) || (step === 'writing' && words > 900)) {
      skipMockAfterError();
      return;
    }
    runMockEvaluation(step, answer, m.autoTriggered);
  }

  function mockPartPayload(skill) {
    var m = state.mock;
    var q = m.questions && m.questions[skill] ? m.questions[skill] : {};
    var fb = m[skill + 'Result'];
    return {
      skill: skill,
      task: q.task || '',
      taskLabel: q.label || '',
      prompt: q.prompt || '',
      answered: !!fb,
      skipped: !fb,
      words: m.wordCounts[skill] || 0,
      feedback: fb ? {
        overall: fb.overall || '',
        summary: fb.summary || '',
        criteria: (Array.isArray(fb.criteria) ? fb.criteria : []).map(function (c) {
          return { name: c.name || '', score: c.score || '', feedback: c.feedback || '' };
        }),
        strengths: Array.isArray(fb.strengths) ? fb.strengths : [],
        improvements: Array.isArray(fb.improvements) ? fb.improvements : [],
        tip: (skill === 'writing' ? fb.rewrite_tip : fb.model_answer) || ''
      } : null
    };
  }

  function runMockReport() {
    var m = state.mock;
    var seq = m.seq;
    clearMockTimer();
    stopMockListening();
    m.phase = 'report_loading';
    m.error = '';
    renderMock();
    saveMockProgress();
    var payload = {
      section: 'mock_report',
      exam: m.exam,
      parts: {
        writing: mockPartPayload('writing'),
        speaking: mockPartPayload('speaking')
      }
    };
    callAI(payload).then(function (result) {
      if (state.mock !== m || m.seq !== seq) return;
      m.report = result;
      m.phase = 'report';
      renderMock();
      saveMockProgress();
    }).catch(function (err) {
      if (state.mock !== m || m.seq !== seq) return;
      m.phase = 'report_error';
      m.error = (err && err.message) ? err.message : 'Something went wrong.';
      renderMock();
      saveMockProgress();
    });
  }

  function updateMockCount() {
    var m = state.mock;
    var el = $('#mock-count');
    var ta = $('#mock-answer');
    if (!el || !ta) return;
    var words = countWords(ta.value);
    el.textContent = words + (words === 1 ? ' word' : ' words');
    if (m.phase === 'running') {
      m.answers[m.step === 0 ? 'writing' : 'speaking'] = ta.value;
      saveMockProgress();
    }
  }

  function handleMockClick(e) {
    var btn = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!btn) return;
    if (btn.id === 'mock-start' || btn.id === 'mock-restart' || btn.id === 'mock-retry-questions') {
      startMockTest();
    } else if (btn.id === 'mock-submit') {
      submitMockStep(false);
    } else if (btn.id === 'mock-mic') {
      toggleMockMic();
    } else if (btn.id === 'mock-retry-eval') {
      retryMockEvaluation();
    } else if (btn.id === 'mock-skip-eval') {
      skipMockAfterError();
    } else if (btn.id === 'mock-retry-report') {
      runMockReport();
    }
  }

  function handleMockInput(e) {
    if (!e.target || e.target.id !== 'mock-answer') return;
    updateMockCount();
    if ($('#mock-error')) setError($('#mock-error'), '');
  }

  function initMock() {
    var panel = $('#panel-mock');
    if (!panel) return;
    panel.addEventListener('click', handleMockClick);
    panel.addEventListener('input', handleMockInput);
  }

  /* ------------------------------------------------------------------ */
  /* Daily AI Assistant (Chat, Summarizer, Task Planner, Study Helper)   */
  /* ------------------------------------------------------------------ */

  var ASSISTANT_TOOLS = ['chat', 'summarize', 'tasks', 'study'];
  var SUMMARY_LENGTH_LABELS = { short: 'Short', medium: 'Medium', detailed: 'Detailed' };
  var STUDY_LEVEL_LABELS = { simple: 'Simple', standard: 'Standard', advanced: 'Advanced' };
  var CHAT_SUGGESTIONS = [
    { label: 'IELTS essay tips', prompt: 'IELTS essay likhne ke liye 3 practical tips do.' },
    { label: 'Active vs passive voice', prompt: 'Active aur passive voice simple mein samjhao.' },
    { label: 'Plan my day', prompt: 'Aaj ke 3 kaam ka schedule kaise banaun?' }
  ];
  var assistantState = {
    tool: 'chat',
    chatMessages: [],
    chatBusy: false,
    summarizeBusy: false,
    tasksBusy: false,
    studyBusy: false
  };

  function saveAssistantChat() {
    var messages = assistantState.chatMessages.slice(-80).map(function (msg) {
      var role = msg.role === 'user' ? 'user' : 'assistant';
      var item = { role: role, content: String(msg.content || '').slice(0, 8000) };
      if (msg.error) {
        item.error = true;
        item.retryText = String(msg.retryText || '').slice(0, 3000);
      }
      return item;
    });
    if (!messages.length) {
      storageRemove(STORAGE_KEYS.chat);
      return;
    }
    storageSet(STORAGE_KEYS.chat, { v: 1, messages: messages });
  }

  function loadAssistantChat() {
    var saved = storageGet(STORAGE_KEYS.chat, null);
    var raw = Array.isArray(saved) ? saved : (saved && Array.isArray(saved.messages) ? saved.messages : []);
    var messages = [];
    raw.forEach(function (msg) {
      if (!msg || typeof msg !== 'object') return;
      var content = typeof msg.content === 'string' ? msg.content.trim() : '';
      if (!content) return;
      if (msg.error) {
        var retryText = typeof msg.retryText === 'string' ? msg.retryText.trim().slice(0, 3000) : '';
        if (!retryText) return;
        messages.push({
          role: 'assistant',
          content: content.slice(0, 8000),
          error: true,
          retryText: retryText
        });
        return;
      }
      messages.push({
        role: msg.role === 'user' ? 'user' : 'assistant',
        content: content.slice(0, 8000)
      });
    });
    return messages.slice(-80);
  }

  function assistantErrorMessage(err) {
    return err && err.message ? String(err.message) : 'Kuch galat ho gaya. Thodi der baad try karo.';
  }

  function cleanStringList(value) {
    if (!Array.isArray(value)) return [];
    return value
      .map(function (item) { return String(item == null ? '' : item).trim(); })
      .filter(function (item) { return !!item; });
  }

  function revealResult(resultEl) {
    if (!resultEl || resultEl.hidden) return;
    try {
      if (typeof resultEl.scrollIntoView === 'function') {
        resultEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    } catch (_) { /* ignore */ }
  }

  function parseTaskLines(value) {
    var seen = {};
    var out = [];
    String(value == null ? '' : value).split(/\r?\n/).forEach(function (rawLine) {
      var task = String(rawLine || '').replace(/\s+/g, ' ').trim();
      if (!task) return;
      var key = task.toLowerCase();
      if (seen[key]) return;
      seen[key] = true;
      out.push(task);
    });
    return out;
  }

  function formatMinutesLabel(minutes) {
    var mins = Number(minutes) || 0;
    if (mins >= 60 && mins % 60 === 0) {
      var hours = mins / 60;
      return hours + (hours === 1 ? ' hour' : ' hours');
    }
    return mins + ' min';
  }

  function updateChatCount() {
    var input = $('#dai-chat-input');
    var countEl = $('#dai-chat-count');
    if (!input || !countEl) return;
    countEl.textContent = input.value.length + ' / 3000';
  }

  function updateSummarizeCount() {
    var input = $('#dai-summarize-text');
    var countEl = $('#dai-summarize-count');
    if (!input || !countEl) return;
    countEl.textContent = input.value.length + ' characters';
  }

  function updateTasksCount() {
    var input = $('#dai-tasks-input');
    var countEl = $('#dai-tasks-count');
    if (!input || !countEl) return;
    var n = parseTaskLines(input.value).length;
    countEl.textContent = n + (n === 1 ? ' task' : ' tasks');
  }

  function updateAssistantCounts() {
    updateChatCount();
    updateSummarizeCount();
    updateTasksCount();
  }

  function activateAssistantTool(name) {
    if (ASSISTANT_TOOLS.indexOf(name) === -1) return;
    assistantState.tool = name;
    $$('.dai-tool').forEach(function (tool) {
      var active = tool.dataset.daiTool === name;
      tool.classList.toggle('active', active);
      tool.setAttribute('aria-selected', active ? 'true' : 'false');
      tool.tabIndex = active ? 0 : -1;
    });
    $$('.dai-pane').forEach(function (pane) {
      var active = pane.dataset.daiPane === name;
      pane.classList.toggle('active', active);
      pane.hidden = !active;
    });
  }

  /* ----- AI Chat Assistant ----- */

  function chatEmptyHtml() {
    var chips = CHAT_SUGGESTIONS.map(function (item) {
      return '<button type="button" class="dai-chip" data-dai-suggestion="' + esc(item.prompt) + '">' + esc(item.label) + '</button>';
    }).join('');
    return '<div class="dai-chat-empty">' +
      '<span class="dai-chat-robot" aria-hidden="true">🤖</span>' +
      '<p><strong>Hi! Main BandBuddy AI hoon.</strong><br>Padhai, exam prep ya daily kaam — jo bhi puchna hai, yahan likho.</p>' +
      '<div class="dai-suggestions" aria-label="Sample prompts">' + chips + '</div>' +
      '</div>';
  }

  function chatMessageHtml(message) {
    if (message.error) {
      return '<div class="dai-msg dai-msg-assistant dai-msg-error">' +
        '<span class="dai-msg-avatar" aria-hidden="true">🤖</span>' +
        '<div class="dai-msg-body"><span class="dai-msg-role">BandBuddy AI</span>' +
        '<div class="dai-bubble"><span>' + esc(message.content) + '</span>' +
        '<button type="button" class="btn btn-secondary dai-retry" data-dai-retry="1">🔄 Try again</button></div></div></div>';
    }
    var isUser = message.role === 'user';
    return '<div class="dai-msg ' + (isUser ? 'dai-msg-user' : 'dai-msg-assistant') + '">' +
      '<span class="dai-msg-avatar" aria-hidden="true">' + (isUser ? '🙂' : '🤖') + '</span>' +
      '<div class="dai-msg-body"><span class="dai-msg-role">' + (isUser ? 'You' : 'BandBuddy AI') + '</span>' +
      '<p class="dai-bubble">' + esc(message.content) + '</p></div></div>';
  }

  function chatTypingHtml() {
    return '<div class="dai-msg dai-msg-assistant dai-msg-typing">' +
      '<span class="dai-msg-avatar" aria-hidden="true">🤖</span>' +
      '<div class="dai-msg-body"><span class="dai-msg-role">BandBuddy AI</span>' +
      '<div class="dai-bubble"><span class="dai-typing">' +
      '<span class="dai-typing-icon" aria-hidden="true">🤖</span>' +
      '<span class="dai-typing-text">Soch raha hoon</span>' +
      '<span class="dai-dots" aria-hidden="true"><i></i><i></i><i></i></span>' +
      '</span></div></div></div>';
  }

  function renderAssistantChat() {
    var log = $('#dai-chat-log');
    if (!log) return;
    if (!assistantState.chatMessages.length && !assistantState.chatBusy) {
      log.innerHTML = chatEmptyHtml();
    } else {
      log.innerHTML = assistantState.chatMessages.map(chatMessageHtml).join('') +
        (assistantState.chatBusy ? chatTypingHtml() : '');
    }
    log.setAttribute('aria-busy', assistantState.chatBusy ? 'true' : 'false');
    var clearBtn = $('#dai-chat-clear');
    if (clearBtn) {
      clearBtn.hidden = !assistantState.chatMessages.length && !assistantState.chatBusy;
      clearBtn.disabled = assistantState.chatBusy;
    }
    try { log.scrollTop = log.scrollHeight; } catch (_) { /* ignore */ }
  }

  function sendChatMessage(rawText) {
    if (assistantState.chatBusy) return;
    var input = $('#dai-chat-input');
    var errEl = $('#dai-chat-error');
    var text = String(rawText == null ? '' : rawText).replace(/\r\n/g, '\n').trim();
    if (!text) {
      setError(errEl, 'Pehle apna message type karo.');
      if (input) focusQuietly(input);
      return;
    }
    if (text.length > 3000) {
      setError(errEl, 'Message 3000 characters se chhota rakho.');
      if (input) focusQuietly(input);
      return;
    }
    setError(errEl, '');
    if (input) input.value = '';
    updateChatCount();
    assistantState.chatMessages.push({ role: 'user', content: text });
    assistantState.chatBusy = true;
    var btn = $('#dai-chat-send');
    setBusy(btn, true, 'Soch raha hoon…');
    renderAssistantChat();

    var history = assistantState.chatMessages
      .filter(function (m) { return !m.error && (m.role === 'user' || m.role === 'assistant'); })
      .slice(-16)
      .map(function (m) { return { role: m.role, content: m.content }; });

    callAI({ section: 'assistant_chat', exam: state.exam, messages: history })
      .then(function (result) {
        var reply = result && result.reply ? String(result.reply).trim() : '';
        if (!reply) throw new Error('AI se reply nahi mila. Please try again.');
        assistantState.chatMessages.push({ role: 'assistant', content: reply });
      })
      .catch(function (err) {
        assistantState.chatMessages.push({
          role: 'assistant',
          content: assistantErrorMessage(err),
          error: true,
          retryText: text
        });
      })
      .then(function () {
        assistantState.chatBusy = false;
        setBusy(btn, false);
        saveAssistantChat();
        renderAssistantChat();
        var chatInput = $('#dai-chat-input');
        if (chatInput) focusQuietly(chatInput);
      });
  }

  function retryAssistantChat() {
    if (assistantState.chatBusy) return;
    var msgs = assistantState.chatMessages;
    var last = msgs[msgs.length - 1];
    if (!last || !last.error) return;
    var text = last.retryText || '';
    msgs.pop();
    var prev = msgs[msgs.length - 1];
    if (prev && prev.role === 'user' && prev.content === text) msgs.pop();
    renderAssistantChat();
    var draftInput = $('#dai-chat-input');
    var draft = draftInput ? draftInput.value : '';
    sendChatMessage(text);
    if (draftInput && draft) {
      draftInput.value = draft;
      updateChatCount();
    }
  }

  function clearAssistantChat() {
    if (assistantState.chatBusy) return;
    assistantState.chatMessages = [];
    saveAssistantChat();
    setError($('#dai-chat-error'), '');
    renderAssistantChat();
    var input = $('#dai-chat-input');
    if (input) focusQuietly(input);
  }

  /* ----- Text Summarizer ----- */

  function renderSummaryResult(result, lengthKey) {
    var summary = result && result.summary ? String(result.summary).trim() : '';
    if (!summary) throw new Error('AI se summary nahi mili. Please try again.');
    var points = cleanStringList(result.key_points);
    var lengthLabel = SUMMARY_LENGTH_LABELS[lengthKey] || 'Summary';
    var html = '<div class="dai-result-head">' +
      '<h5 class="dai-result-title"><span aria-hidden="true">📝</span><span>Summary</span></h5>' +
      '<div class="dai-result-meta"><span class="dai-pill">' + esc(lengthLabel) + '</span>' +
      '<span class="dai-pill">' + esc(countWords(summary)) + ' words</span></div></div>';
    html += '<p class="dai-summary-text">' + esc(summary) + '</p>';
    if (points.length) {
      html += '<div class="dai-block"><h5><span aria-hidden="true">🔑</span> Key points</h5>' +
        '<ul class="dai-list">' + points.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul></div>';
    }
    return html;
  }

  function submitSummarize() {
    if (assistantState.summarizeBusy) return;
    var textEl = $('#dai-summarize-text');
    var lengthEl = $('#dai-summarize-length');
    var errEl = $('#dai-summarize-error');
    var resultEl = $('#dai-summarize-result');
    var btn = $('#dai-summarize-submit');
    if (!textEl || !resultEl || !btn) return;

    var text = textEl.value.replace(/\r\n/g, '\n').trim();
    if (text.length < 100) {
      setError(errEl, 'Summary ke liye kam se kam 100 characters ka text paste karo.');
      focusQuietly(textEl);
      return;
    }
    if (text.length > 12000) {
      setError(errEl, 'Text 12,000 characters se lamba hai. Thoda chhota karke try karo.');
      focusQuietly(textEl);
      return;
    }
    var lengthKey = lengthEl ? lengthEl.value : 'medium';
    if (!SUMMARY_LENGTH_LABELS[lengthKey]) {
      setError(errEl, 'Choose a valid summary length.');
      return;
    }

    setError(errEl, '');
    assistantState.summarizeBusy = true;
    setBusy(btn, true, 'Summarizing…');
    showLoading(resultEl, 'Summary ban raha hai…');

    callAI({ section: 'assistant_summarize', exam: state.exam, text: text, length: lengthKey })
      .then(function (result) {
        resultEl.innerHTML = renderSummaryResult(result, lengthKey);
        resultEl.hidden = false;
        revealResult(resultEl);
      })
      .catch(function (err) {
        setError(errEl, '');
        showError(resultEl, assistantErrorMessage(err), 'summarize');
        revealResult(resultEl);
      })
      .then(function () {
        assistantState.summarizeBusy = false;
        setBusy(btn, false);
      });
  }

  /* ----- Daily Task Planner ----- */

  function renderTasksResult(result, request) {
    var schedule = result && Array.isArray(result.schedule)
      ? result.schedule.filter(function (slot) { return slot && slot.task; })
      : [];
    if (!schedule.length) throw new Error('AI se schedule nahi mila. Please try again.');

    var title = result.title ? String(result.title).trim() : 'Your daily plan';
    var taskCount = request.tasks.length;
    var html = '<div class="dai-result-head">' +
      '<h5 class="dai-result-title"><span aria-hidden="true">🗓️</span><span>' + esc(title) + '</span></h5>' +
      '<div class="dai-result-meta">' +
      '<span class="dai-pill">' + esc(taskCount + (taskCount === 1 ? ' task' : ' tasks')) + '</span>' +
      '<span class="dai-pill">' + esc(formatMinutesLabel(request.durationMinutes) + ' from ' + request.startTime) + '</span>' +
      '</div></div>';
    if (result.summary) {
      html += '<p class="dai-summary-text">' + esc(String(result.summary)) + '</p>';
    }

    var priority = cleanStringList(result.priority_tasks);
    if (priority.length) {
      html += '<div class="dai-block"><h5><span aria-hidden="true">⭐</span> Priority first</h5>' +
        '<ol class="dai-priority">' + priority.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ol></div>';
    }

    html += '<div class="dai-block"><h5><span aria-hidden="true">🕒</span> Time-blocked schedule</h5>' +
      '<ol class="dai-timeline">' + schedule.map(function (slot) {
        var isBreak = slot.type === 'break';
        var start = slot.start ? String(slot.start) : '—';
        var end = slot.end ? String(slot.end) : '';
        return '<li class="dai-slot' + (isBreak ? ' is-break' : '') + '">' +
          '<span class="dai-slot-time"><strong>' + esc(start) + '</strong>' +
          (end ? '<span>– ' + esc(end) + '</span>' : '') + '</span>' +
          '<div class="dai-slot-body"><span class="dai-slot-tag">' + (isBreak ? '☕ Break' : '🎯 Focus') + '</span>' +
          '<p class="dai-slot-task">' + esc(slot.task) + '</p></div></li>';
      }).join('') + '</ol></div>';

    var carryOver = cleanStringList(result.carry_over);
    if (carryOver.length) {
      html += '<div class="dai-callout dai-callout-warn">' +
        '<span class="dai-callout-icon" aria-hidden="true">📦</span>' +
        '<div><strong>Carry over to later</strong>' + esc(carryOver.join(' · ')) + '</div></div>';
    }

    var tips = cleanStringList(result.tips);
    if (tips.length) {
      html += '<div class="dai-block"><h5><span aria-hidden="true">💡</span> Tips to stay on track</h5>' +
        '<ul class="dai-list">' + tips.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></div>';
    }
    return html;
  }

  function submitTasksPlan() {
    if (assistantState.tasksBusy) return;
    var textEl = $('#dai-tasks-input');
    var startEl = $('#dai-tasks-start');
    var durationEl = $('#dai-tasks-duration');
    var errEl = $('#dai-tasks-error');
    var resultEl = $('#dai-tasks-result');
    var btn = $('#dai-tasks-submit');
    if (!textEl || !resultEl || !btn) return;

    var tasks = parseTaskLines(textEl.value);
    if (!tasks.length) {
      setError(errEl, 'Aaj ke liye kam se kam ek task likho (har line par ek).');
      focusQuietly(textEl);
      return;
    }
    if (tasks.length > 30) {
      setError(errEl, 'Ek baar mein 30 se zyada tasks mat daalo — schedule realistic nahi rahega.');
      focusQuietly(textEl);
      return;
    }
    if (tasks.some(function (t) { return t.length > 180; })) {
      setError(errEl, 'Har task 180 characters se chhota rakho.');
      focusQuietly(textEl);
      return;
    }

    var startTime = startEl ? startEl.value.trim() : '';
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)) {
      setError(errEl, 'Valid start time choose karo (HH:MM).');
      if (startEl) focusQuietly(startEl);
      return;
    }
    var durationMinutes = parseInt(durationEl ? durationEl.value : '', 10);
    if (!isFinite(durationMinutes) || durationMinutes < 30 || durationMinutes > 960) {
      setError(errEl, 'Time available choose karo (30 minutes se 16 hours tak).');
      if (durationEl) focusQuietly(durationEl);
      return;
    }

    var request = { tasks: tasks, startTime: startTime, durationMinutes: durationMinutes };
    setError(errEl, '');
    assistantState.tasksBusy = true;
    setBusy(btn, true, 'Planning your day…');
    showLoading(resultEl, 'Aapka din plan ho raha hai…');

    callAI({
      section: 'assistant_tasks',
      exam: state.exam,
      tasks: tasks,
      startTime: startTime,
      durationMinutes: durationMinutes
    })
      .then(function (result) {
        resultEl.innerHTML = renderTasksResult(result, request);
        resultEl.hidden = false;
        revealResult(resultEl);
      })
      .catch(function (err) {
        setError(errEl, '');
        showError(resultEl, assistantErrorMessage(err), 'tasks');
        revealResult(resultEl);
      })
      .then(function () {
        assistantState.tasksBusy = false;
        setBusy(btn, false);
      });
  }

  /* ----- Study Helper ----- */

  function renderStudyResult(result, levelKey) {
    var explanation = result && result.explanation ? String(result.explanation).trim() : '';
    var points = cleanStringList(result && result.key_points);
    if (!explanation && !points.length) throw new Error('AI se explanation nahi mili. Please try again.');
    var title = result && result.title ? String(result.title).trim() : 'Study topic';
    var examples = cleanStringList(result && result.examples);
    var practice = Array.isArray(result && result.practice)
      ? result.practice
          .map(function (item) {
            return {
              question: String(item && item.question != null ? item.question : '').trim(),
              answer: String(item && item.answer != null ? item.answer : '').trim()
            };
          })
          .filter(function (item) { return item.question && item.answer; })
      : [];
    var tip = result && result.tip ? String(result.tip).trim() : '';

    var html = '<div class="dai-result-head">' +
      '<h5 class="dai-result-title"><span aria-hidden="true">🎓</span><span>' + esc(title) + '</span></h5>' +
      '<div class="dai-result-meta"><span class="dai-pill">' + esc(STUDY_LEVEL_LABELS[levelKey] || 'Standard') + ' level</span></div></div>';
    if (explanation) {
      html += '<p class="dai-explanation">' + esc(explanation) + '</p>';
    }
    if (points.length) {
      html += '<div class="dai-block"><h5><span aria-hidden="true">🔑</span> Key points</h5>' +
        '<ul class="dai-list">' + points.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul></div>';
    }
    if (examples.length) {
      html += '<div class="dai-block"><h5><span aria-hidden="true">✨</span> Examples</h5>' +
        '<ul class="dai-list">' + examples.map(function (ex) { return '<li>' + esc(ex) + '</li>'; }).join('') + '</ul></div>';
    }
    if (practice.length) {
      html += '<div class="dai-block"><h5><span aria-hidden="true">🧠</span> Check your understanding</h5>' +
        '<div class="dai-practice">' + practice.map(function (item) {
          return '<details class="dai-practice-item">' +
            '<summary><span class="dai-practice-q">' + esc(item.question) + '</span></summary>' +
            '<p class="dai-practice-answer"><strong>Answer:</strong> ' + esc(item.answer) + '</p></details>';
        }).join('') + '</div></div>';
    }
    if (tip) {
      html += '<div class="dai-callout dai-callout-good">' +
        '<span class="dai-callout-icon" aria-hidden="true">💡</span>' +
        '<div><strong>Study tip</strong>' + esc(tip) + '</div></div>';
    }
    return html;
  }

  function submitStudy() {
    if (assistantState.studyBusy) return;
    var topicEl = $('#dai-study-topic');
    var levelEl = $('#dai-study-level');
    var errEl = $('#dai-study-error');
    var resultEl = $('#dai-study-result');
    var btn = $('#dai-study-submit');
    if (!topicEl || !resultEl || !btn) return;

    var topic = topicEl.value.replace(/\s+/g, ' ').trim();
    if (topic.length < 2) {
      setError(errEl, 'Topic ya sawaal likho (kam se kam 2 characters).');
      focusQuietly(topicEl);
      return;
    }
    if (topic.length > 300) {
      setError(errEl, 'Topic 300 characters se chhota rakho.');
      focusQuietly(topicEl);
      return;
    }
    var levelKey = levelEl ? levelEl.value : 'standard';
    if (!STUDY_LEVEL_LABELS[levelKey]) {
      setError(errEl, 'Choose a valid explanation level.');
      return;
    }

    setError(errEl, '');
    assistantState.studyBusy = true;
    setBusy(btn, true, 'Samjha raha hoon…');
    showLoading(resultEl, 'Topic ko simple bana raha hoon…');

    callAI({ section: 'assistant_study', exam: state.exam, topic: topic, level: levelKey })
      .then(function (result) {
        resultEl.innerHTML = renderStudyResult(result, levelKey);
        resultEl.hidden = false;
        revealResult(resultEl);
      })
      .catch(function (err) {
        setError(errEl, '');
        showError(resultEl, assistantErrorMessage(err), 'study');
        revealResult(resultEl);
      })
      .then(function () {
        assistantState.studyBusy = false;
        setBusy(btn, false);
      });
  }

  function initAssistant() {
    var root = $('#daily-ai-assistant');
    if (!root) return;

    assistantState.chatMessages = loadAssistantChat();

    var toolsWrap = $('.dai-tools', root);
    var tools = $$('.dai-tool', root);
    if (toolsWrap) {
      toolsWrap.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('.dai-tool') : null;
        if (!btn || !toolsWrap.contains(btn)) return;
        activateAssistantTool(btn.dataset.daiTool || '');
      });
      toolsWrap.addEventListener('keydown', function (e) {
        var idx = tools.indexOf(document.activeElement);
        if (idx === -1) return;
        var next = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (idx + 1) % tools.length;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (idx - 1 + tools.length) % tools.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = tools.length - 1;
        if (next === null) return;
        e.preventDefault();
        activateAssistantTool(tools[next].dataset.daiTool || '');
        tools[next].focus();
      });
    }

    var chatForm = $('#dai-chat-form');
    if (chatForm) {
      chatForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var input = $('#dai-chat-input');
        sendChatMessage(input ? input.value : '');
      });
    }
    var chatInput = $('#dai-chat-input');
    if (chatInput) {
      chatInput.addEventListener('input', function () {
        updateChatCount();
        if (chatInput.value.trim()) setError($('#dai-chat-error'), '');
      });
      chatInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
          e.preventDefault();
          if (chatForm) chatForm.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        }
      });
    }
    var chatLog = $('#dai-chat-log');
    if (chatLog) {
      chatLog.addEventListener('click', function (e) {
        var target = e.target && e.target.closest ? e.target.closest('button') : null;
        if (!target) return;
        if (target.hasAttribute('data-dai-suggestion')) {
          var prompt = target.getAttribute('data-dai-suggestion') || '';
          if (prompt) sendChatMessage(prompt);
        } else if (target.hasAttribute('data-dai-retry')) {
          retryAssistantChat();
        }
      });
    }
    var chatClear = $('#dai-chat-clear');
    if (chatClear) chatClear.addEventListener('click', clearAssistantChat);

    var summarizeForm = $('#dai-summarize-form');
    if (summarizeForm) {
      summarizeForm.addEventListener('submit', function (e) {
        e.preventDefault();
        submitSummarize();
      });
    }
    var summarizeText = $('#dai-summarize-text');
    if (summarizeText) {
      summarizeText.addEventListener('input', function () {
        updateSummarizeCount();
        setError($('#dai-summarize-error'), '');
      });
    }

    var tasksForm = $('#dai-tasks-form');
    if (tasksForm) {
      tasksForm.addEventListener('submit', function (e) {
        e.preventDefault();
        submitTasksPlan();
      });
    }
    var tasksInput = $('#dai-tasks-input');
    if (tasksInput) {
      tasksInput.addEventListener('input', function () {
        updateTasksCount();
        setError($('#dai-tasks-error'), '');
      });
    }

    var studyForm = $('#dai-study-form');
    if (studyForm) {
      studyForm.addEventListener('submit', function (e) {
        e.preventDefault();
        submitStudy();
      });
    }
    var studyTopic = $('#dai-study-topic');
    if (studyTopic) {
      studyTopic.addEventListener('input', function () {
        setError($('#dai-study-error'), '');
      });
    }

    [
      ['#dai-summarize-result', submitSummarize],
      ['#dai-tasks-result', submitTasksPlan],
      ['#dai-study-result', submitStudy]
    ].forEach(function (pair) {
      var el = $(pair[0]);
      if (!el) return;
      el.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('button[data-retry]') : null;
        if (btn) pair[1]();
      });
    });

    activateAssistantTool('chat');
    updateAssistantCounts();
    renderAssistantChat();
  }

  /* ------------------------------------------------------------------ */
  /* Exam switching + init                                               */
  /* ------------------------------------------------------------------ */

  function setExam(exam, silent, options) {
    var opts = options || {};
    if (!EXAM_DATA[exam]) return;
    if (state.exam === exam && !silent) return;
    state.exam = exam;
    storageSet(STORAGE_KEYS.exam, exam);

    $$('.exam-btn').forEach(function (btn) {
      var active = btn.dataset.exam === exam;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    var examSwitch = $('.exam-switch');
    if (examSwitch) {
      examSwitch.classList.toggle('is-pte', exam === 'pte');
      examSwitch.setAttribute('data-exam', exam);
    }

    if ('speechSynthesis' in window) window.speechSynthesis.cancel();

    var cfg = EXAM_DATA[exam];

    if (!opts.initialRestore) {
      // Switching exam starts a clean practice session for the new exam.
      storageRemove(STORAGE_KEYS.writing);
      storageRemove(STORAGE_KEYS.speaking);
      storageRemove(STORAGE_KEYS.planner);
      storageRemove(STORAGE_KEYS.mock);
      invalidateTranslation('writing');
      invalidateTranslation('speaking');
      invalidateTranslation('mock');
    }

    // Writing
    fillSelect($('#writing-task'), cfg.writingTasks);
    syncWritingTask();
    if (opts.initialRestore) {
      if (!restoreWritingProgress()) {
        clearWritingFeedback();
        loadWritingQuestion({ clearAnswer: true });
      }
    } else {
      clearWritingFeedback();
      loadWritingQuestion({ clearAnswer: true });
    }

    // Speaking
    fillSelect($('#speaking-task'), cfg.speakingTasks);
    if (opts.initialRestore) {
      if (!restoreSpeakingProgress()) {
        onSpeakingTaskChange();
      }
    } else {
      stopListening();
      onSpeakingTaskChange();
    }

    // Planner
    $('#plan-target-label').textContent = cfg.targetLabel;
    fillSelect(
      $('#plan-target'),
      cfg.plannerTargets.map(function (v) { return { value: v, label: v }; }),
      cfg.targetDefault
    );
    if (opts.initialRestore) {
      if (!restorePlannerProgress()) clearPlannerFeedback();
    } else {
      clearPlannerFeedback();
      persistPlannerProgress();
    }

    // Mock Test: restore an active test/report, otherwise show a fresh intro
    if (opts.initialRestore) {
      if (!restoreMockProgress()) {
        resetMockTest();
        state.mock.exam = exam;
        renderMock();
      }
    } else {
      resetMockTest();
      state.mock.exam = exam;
      renderMock();
    }

    // Home dashboard
    loadDailyChallenge();
  }

  /* ------------------------------------------------------------------ */
  /* Theme switcher (design only, saved locally)                          */
  /* ------------------------------------------------------------------ */

  var THEME_KEY = 'bandbuddy_theme_v1';

  function applyTheme(theme) {
    var dark = theme === 'dark';
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    var btn = $('#theme-toggle');
    if (btn) {
      btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
      btn.setAttribute('aria-label', dark ? 'Light mode on karein' : 'Dark mode on karein');
      btn.title = dark ? 'Light mode' : 'Dark mode';
      var icon = btn.querySelector('.theme-icon');
      if (icon) icon.textContent = dark ? '☀️' : '🌙';
      var label = btn.querySelector('.theme-label');
      if (label) label.textContent = dark ? 'Light' : 'Dark';
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#0b1020' : '#5b21b6');
  }

  function initTheme() {
    var saved = null;
    try { saved = window.localStorage.getItem(THEME_KEY); } catch (e) {}
    var theme = saved === 'dark' || saved === 'light'
      ? saved
      : (document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');
    applyTheme(theme);
    var btn = $('#theme-toggle');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      try { window.localStorage.setItem(THEME_KEY, next); } catch (e) {}
      applyTheme(next);
    });
  }

  function init() {
    initTheme();
    initSpeech();
    initTabs();
    initWriting();
    initSpeaking();
    initMock();
    initPlanner();
    initFeedbackTools();
    initRetryButtons();
    initDashboard();
    initAssistant();
    initTranslator();

    $$('.exam-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var exam = btn.dataset.exam;
        if (exam === state.exam) return;
        if (!confirmReplaceWritingQuestion()) return;
        if (!confirmLeaveMockTest()) return;
        setExam(exam);
      });
    });

    var savedExam = storageGet(STORAGE_KEYS.exam, 'ielts');
    if (!EXAM_DATA[savedExam]) savedExam = 'ielts';
    setExam(savedExam, true, { initialRestore: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
