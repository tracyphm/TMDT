/* ============================================================
   QUIZ APP — script.js
   Tính năng:
     - Fetch JSON theo môn học được chọn
     - Cắt khoảng câu hỏi (từ...đến)
     - Hiển thị 1 câu / lần với instant feedback
     - Lưu trạng thái câu trả lời (không xóa khi quay lại)
     - Điều hướng Trước / Tiếp
   ============================================================ */

/* ---------- Cấu hình môn học ----------
   Mỗi entry: { name, file }
   → Thêm môn mới vào đây + tạo file JSON tương ứng
*/
const SUBJECTS = {
  tmdt:        { name: 'Internet & Thương mại điện tử', file: 'tmdt.json' },
  qdtc:        { name: 'Quản trị dữ liệu tài chính',    file: 'qdtc.json' },
  laptrinhweb: { name: 'Lập trình Web',                  file: 'laptrinhweb.json' },
};

/* ---------- Trạng thái ứng dụng (State) ---------- */
let allQuestions     = [];   // Toàn bộ câu hỏi sau khi fetch
let currentQuestions = [];   // Câu hỏi đã cắt theo khoảng chọn
let currentIndex     = 0;    // Vị trí câu hiện tại trong currentQuestions

// userAnswers: lưu đáp án người dùng đã chọn
// key   = index câu trong currentQuestions (0-based)
// value = chữ cái đáp án: 'A' | 'B' | 'C' | 'D'
// VD: { 0: 'D', 2: 'A', 5: 'B' }
let userAnswers = {};

/* ---------- Lấy tham chiếu DOM ---------- */
const subjectSelect   = document.getElementById('subject-select');
const rangeSection    = document.getElementById('range-section');
const totalBadge      = document.getElementById('total-badge');
const fromInput       = document.getElementById('from-input');
const toInput         = document.getElementById('to-input');
const startBtn        = document.getElementById('start-btn');
const loadingEl       = document.getElementById('loading');

const quizSection     = document.getElementById('quiz-section');
const progressFill    = document.getElementById('progress-fill');
const questionCounter = document.getElementById('question-counter');
const questionText    = document.getElementById('question-text');
const optionsContainer= document.getElementById('options-container');
const feedbackEl      = document.getElementById('feedback');
const prevBtn         = document.getElementById('prev-btn');
const nextBtn         = document.getElementById('next-btn');
const backSetupBtn    = document.getElementById('back-setup-btn');

/* =============================================================
   SỰ KIỆN (Event Listeners)
   ============================================================= */
subjectSelect .addEventListener('change', handleSubjectChange);
startBtn      .addEventListener('click',  startQuiz);
prevBtn       .addEventListener('click',  () => navigate(-1));
nextBtn       .addEventListener('click',  () => navigate(1));
backSetupBtn  .addEventListener('click',  backToSetup);

/* =============================================================
   1. CHỌN MÔN HỌC → fetch JSON
   ============================================================= */
async function handleSubjectChange() {
  const key = subjectSelect.value;

  // Ẩn tất cả nếu chọn lại placeholder
  if (!key) {
    rangeSection.classList.add('hidden');
    quizSection .classList.add('hidden');
    return;
  }

  // Hiện loading, ẩn range cũ
  rangeSection .classList.add('hidden');
  quizSection  .classList.add('hidden');
  loadingEl    .classList.remove('hidden');

  try {
    const res = await fetch(SUBJECTS[key].file);

    // Nếu server trả về lỗi (404, 500…)
    if (!res.ok) throw new Error(`Không tìm thấy file "${SUBJECTS[key].file}"`);

    allQuestions = await res.json();

    // Cập nhật badge tổng số câu
    totalBadge.textContent = `📋 Tổng số câu: ${allQuestions.length}`;

    // Đặt lại giá trị mặc định cho input khoảng
    fromInput.value = 1;
    fromInput.max   = allQuestions.length;
    toInput.value   = Math.min(50, allQuestions.length);
    toInput.max     = allQuestions.length;

    rangeSection.classList.remove('hidden');
  } catch (err) {
    alert(`⚠️ Lỗi tải dữ liệu: ${err.message}`);
  } finally {
    loadingEl.classList.add('hidden');
  }
}

/* =============================================================
   2. BẮT ĐẦU ÔN → cắt khoảng câu hỏi
   ============================================================= */
function startQuiz() {
  const from = parseInt(fromInput.value, 10);
  const to   = parseInt(toInput.value,   10);

  // Validate
  if (
    isNaN(from) || isNaN(to)    ||
    from < 1                    ||
    to   < from                 ||
    to   > allQuestions.length
  ) {
    alert(`⚠️ Khoảng không hợp lệ!\nVui lòng nhập từ 1 đến ${allQuestions.length}, và câu đến ≥ câu từ.`);
    return;
  }

  // Cắt mảng (slice dùng chỉ số 0-based nên trừ 1)
  currentQuestions = allQuestions.slice(from - 1, to);
  currentIndex     = 0;
  userAnswers      = {};           // Reset lịch sử trả lời

  quizSection.classList.remove('hidden');
  quizSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  renderQuestion();
}

/* =============================================================
   3. RENDER CÂU HỎI HIỆN TẠI
   ============================================================= */
function renderQuestion() {
  const q     = currentQuestions[currentIndex];
  const total = currentQuestions.length;

  /* --- Progress --- */
  const pct = ((currentIndex + 1) / total) * 100;
  progressFill   .style.width  = `${pct}%`;
  questionCounter.textContent  = `Câu ${currentIndex + 1} / ${total}`;

  /* --- Nội dung câu hỏi --- */
  questionText.textContent = q.cau_hoi;

  /* --- Xóa nội dung cũ --- */
  optionsContainer.innerHTML = '';
  feedbackEl.className       = 'feedback hidden';
  feedbackEl.textContent     = '';

  /* --- Render 4 đáp án --- */
  q.options.forEach((optText) => {
    // Ký tự đầu của chuỗi: "A", "B", "C", "D"
    const letter = optText.charAt(0);

    const btn = document.createElement('button');
    btn.className        = 'option-btn';
    btn.textContent      = optText;
    btn.dataset.letter   = letter;

    const savedAnswer = userAnswers[currentIndex];

    if (savedAnswer !== undefined) {
      /* ── Câu đã trả lời: khôi phục trạng thái ── */
      btn.disabled = true;
      applyAnswerStyle(btn, letter, savedAnswer, q.dap_an_dung);
    } else {
      /* ── Câu chưa trả lời: gắn sự kiện click ── */
      btn.addEventListener('click', () => handleAnswer(letter));
    }

    optionsContainer.appendChild(btn);
  });

  /* --- Khôi phục feedback nếu đã trả lời --- */
  if (userAnswers[currentIndex] !== undefined) {
    showFeedback(userAnswers[currentIndex], q.dap_an_dung);
  }

  /* --- Cập nhật nút điều hướng --- */
  prevBtn.disabled = currentIndex === 0;
  nextBtn.disabled = currentIndex === total - 1;
}

/* =============================================================
   4. XỬ LÝ KHI CHỌN ĐÁP ÁN
   ============================================================= */
function handleAnswer(selectedLetter) {
  // Guard: không làm gì nếu đã trả lời (double-click hoặc race condition)
  if (userAnswers[currentIndex] !== undefined) return;

  const q = currentQuestions[currentIndex];

  // Lưu đáp án vào state
  userAnswers[currentIndex] = selectedLetter;

  // Disable + tô màu tất cả các nút
  const buttons = optionsContainer.querySelectorAll('.option-btn');
  buttons.forEach((btn) => {
    btn.disabled = true;
    applyAnswerStyle(btn, btn.dataset.letter, selectedLetter, q.dap_an_dung);
  });

  // Hiện feedback
  showFeedback(selectedLetter, q.dap_an_dung);
}

/* =============================================================
   5. TÔ MÀU ĐÁP ÁN
   ============================================================= */
/**
 * @param {HTMLButtonElement} btn        - Nút cần tô màu
 * @param {string}            letter     - Chữ cái của nút này ('A'|'B'|'C'|'D')
 * @param {string}            selected   - Đáp án người dùng đã chọn
 * @param {string}            correct    - Đáp án đúng từ dữ liệu
 */
function applyAnswerStyle(btn, letter, selected, correct) {
  if (letter === correct) {
    // Luôn tô XANH cho đáp án đúng
    btn.classList.add('correct');
  } else if (letter === selected && selected !== correct) {
    // Tô ĐỎ chỉ khi người dùng chọn SAI và đây là đáp án họ chọn
    btn.classList.add('wrong');
  }
}

/* =============================================================
   6. HIỆN THÔNG BÁO KẾT QUẢ (FEEDBACK)
   ============================================================= */
function showFeedback(selected, correct) {
  feedbackEl.classList.remove('hidden', 'is-correct', 'is-wrong');

  if (selected === correct) {
    feedbackEl.textContent = '✅ Chính xác!';
    feedbackEl.classList.add('is-correct');
  } else {
    feedbackEl.textContent = `❌ Sai rồi! Đáp án đúng là: ${correct}.`;
    feedbackEl.classList.add('is-wrong');
  }
}

/* =============================================================
   7. ĐIỀU HƯỚNG TRƯỚC / SAU
   ============================================================= */
function navigate(direction) {
  const newIndex = currentIndex + direction;

  // Giữ trong phạm vi hợp lệ
  if (newIndex < 0 || newIndex >= currentQuestions.length) return;

  currentIndex = newIndex;
  renderQuestion();

  // Cuộn lên đầu quiz card khi chuyển câu (UX mobile)
  quizSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* =============================================================
   8. QUAY VỀ SETUP
   ============================================================= */
function backToSetup() {
  quizSection.classList.add('hidden');
  // Reset state
  currentQuestions = [];
  currentIndex     = 0;
  userAnswers      = {};
  // Cuộn về setup card
  document.getElementById('setup-card').scrollIntoView({ behavior: 'smooth' });
}
