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

  /* ------------------------------------------------------------------ */
  /* State + tiny DOM helpers                                            */
  /* ------------------------------------------------------------------ */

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
    wordsOpen: false
  };

  // Latest feedback per section, kept so Word Coach saves and the Hinglish toggle can act on it.
  var feedbackState = { writing: null, speaking: null };

  var STORAGE_KEYS = {
    streak: 'bandbuddy_streak_v1',
    words: 'bandbuddy_words_v1',
    daily: 'bandbuddy_daily_v1'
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
      '<div class="score-badge"><span class="score-label">' + esc(scoreLabel) + '</span>' +
      '<span class="score-value">' + esc(result.overall || '—') + '</span></div>' +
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
      '<div class="score-badge"><span class="score-label">' + esc(scoreLabel) + '</span>' +
      '<span class="score-value">' + esc(orig.overall || '—') + '</span></div>' +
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
      html += '<div class="alert error hinglish-error" role="alert">' + esc(st.hinglishError) + '</div>';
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
  }

  function toggleHinglish(section) {
    var st = feedbackState[section];
    if (!st || st.hinglishLoading) return;

    if (st.hinglish) {
      st.showHinglish = !st.showHinglish;
      st.hinglishError = '';
      renderFeedbackView(section);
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
    }).catch(function (err) {
      if (feedbackState[section] !== st) return;
      st.hinglishLoading = false;
      st.hinglishError = 'Hinglish explanation load nahi hua: ' + ((err && err.message) ? err.message : 'Something went wrong.') + ' Dobara try karne ke liye button phir se dabayein.';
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

  function showError(resultEl, message) {
    resultEl.hidden = false;
    resultEl.innerHTML = '<div class="alert error" role="alert">' + esc(message) + '</div>';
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
      '<button type="button" class="btn btn-secondary" id="challenge-retry">🔄 Dobara try karo</button>';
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
    if (challenge.tip) html += '<p class="challenge-tip">💡 ' + esc(challenge.tip) + '</p>';
    html += '<button type="button" class="btn btn-primary" id="challenge-start">▶ Start challenge</button>';
    $('#challenge-body').innerHTML = html;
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
    $('#writing-answer').addEventListener('input', function () {
      updateCount('#writing-answer', '#writing-count');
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
        showError(resultEl, err.message || 'Something went wrong. Please try again.');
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
      return;
    }
    var idx = Math.floor(Math.random() * bank.length);
    if (bank.length > 1 && idx === state.questionIndex) {
      idx = (idx + 1) % bank.length;
    }
    state.questionIndex = idx;
    state.currentQuestion = bank[idx];
    $('#speaking-question').textContent = state.currentQuestion;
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
        showError(resultEl, err.message || 'Something went wrong. Please try again.');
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
      setBusy(btn, true, 'Building your study plan…');
      showLoading(resultEl, 'Planning your weeks around your exam date…');

      callAI(payload).then(function (result) {
        if (state.exam !== exam) return;
        resultEl.innerHTML = renderPlanResult(result);
        recordPractice();
      }).catch(function (err) {
        if (state.exam !== exam) return;
        showError(resultEl, err.message || 'Something went wrong. Please try again.');
      }).finally(function () {
        setBusy(btn, false);
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Exam switching + init                                               */
  /* ------------------------------------------------------------------ */

  function setExam(exam, silent) {
    if (!EXAM_DATA[exam]) return;
    if (state.exam === exam && !silent) return;
    state.exam = exam;

    $$('.exam-btn').forEach(function (btn) {
      var active = btn.dataset.exam === exam;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    if ('speechSynthesis' in window) window.speechSynthesis.cancel();

    var cfg = EXAM_DATA[exam];

    // Writing: load a fresh AI question for the selected exam + task
    fillSelect($('#writing-task'), cfg.writingTasks);
    syncWritingTask();
    clearWritingFeedback();
    loadWritingQuestion({ clearAnswer: true });

    // Speaking
    stopListening();
    fillSelect($('#speaking-task'), cfg.speakingTasks);
    onSpeakingTaskChange();

    // Planner
    $('#plan-target-label').textContent = cfg.targetLabel;
    fillSelect(
      $('#plan-target'),
      cfg.plannerTargets.map(function (v) { return { value: v, label: v }; }),
      cfg.targetDefault
    );
    clearPlannerFeedback();

    // Home dashboard
    loadDailyChallenge();
  }

  function init() {
    initSpeech();
    initTabs();
    initWriting();
    initSpeaking();
    initPlanner();
    initFeedbackTools();
    initDashboard();

    $$('.exam-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var exam = btn.dataset.exam;
        if (exam === state.exam) return;
        if (!confirmReplaceWritingQuestion()) return;
        setExam(exam);
      });
    });

    setExam('ielts', true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
