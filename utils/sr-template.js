(function (root) {
  'use strict';

  var NS = (root.UPSAutomation = root.UPSAutomation || {});

  var PAGES = [
    {
      page: 1,
      title: 'Identity',
      questions: [
        { id: 'area', label: 'Area', kind: 'identity' },
        { id: 'branchName', label: 'Nama Cabang', kind: 'identity' },
        { id: 'branchCode', label: 'Kode Cabang', kind: 'identity' },
        { id: 'tier', label: 'Cabang Tier', kind: 'identity' }
      ]
    },
    {
      page: 2,
      title: 'UPS Section',
      questions: [
        {
          id: 'q5',
          label: 'Apakah UPS berfungsi dalam keadaan normal dan terpasang kabel RS232/USB ke server VM?',
          options: ['Ya', 'Tidak', 'Tidak ada UPS'],
          answer: 'Ya'
        },
        {
          id: 'q6',
          label: 'Apakah seluruh perangkat infrastruktur IT terhubung ke UPS?',
          note: 'Semua perangkat IT yaitu Server, Switch, Router terbackup Oleh UPS',
          options: ['Ya', 'Tidak'],
          answer: 'Ya'
        },
        {
          id: 'q7',
          label: 'Apakah UPS steril dari perangkat lain selain perangkat infrastruktur IT?',
          options: ['Ya', 'Tidak', 'Tidak Ada Rak Server & UPS'],
          answer: 'Ya'
        },
        {
          id: 'q8',
          label: 'Apakah posisi UPS diberikan jarak atau diletakkan di luar rak server?',
          note: 'Penempatan UPS berada luar RAK Server',
          options: ['Ya', 'Tidak', 'Tidak Ada Rak Server & UPS'],
          answer: 'Ya'
        }
      ]
    },
    {
      page: 3,
      title: 'TS Section',
      questions: [
        {
          id: 'q9',
          label: 'Apakah Harddisk Back-Up (External) terhubung ke TS Server?',
          note: 'Jika Hardisk Backup (External) tidak terpasang/tidak ada segera Eskalasi ke Area Leader',
          options: ['Ya', 'Tidak', 'Tidak Ada Hardisk Backup External'],
          answer: 'Ya'
        },
        {
          id: 'q10',
          label: 'Apakah Regular Back-Up berjalan dalam keadaan normal setiap hari?',
          note: 'Jika Reguler Backup tidak berjalan, Segera Follow Up ke Area Leader',
          options: ['Ya', 'Tidak', 'Tidak Ada Hardisk Backup External'],
          answer: 'Ya'
        }
      ]
    },
    {
      page: 4,
      title: 'Server room',
      questions: [
        {
          id: 'q11',
          label: 'Apakah seluruh perangkat infrastruktur IT yang terdapat di dalam ruang server berada di dalam rak server?',
          note: 'Semua perangkat IT yaitu Server, Network dan UPS ada di dalam Rak Server',
          options: ['Ya', 'Tidak', 'Tidak Ada Rak Server'],
          answer: 'Ya'
        },
        {
          id: 'q12',
          label: 'Apakah pintu depan dan belakang rak server terkunci?',
          note: 'Ruangan Server dan Rak Server harus dalam keadaan terkunci dan kunci disimpan di GA/Security',
          options: ['Ya, pintu depan dan belakang terkunci', 'Hanya pintu depan yang terkunci', 'Hanya pintu belakang yang terkunci', 'Kedua pintu tidak terkunci'],
          answer: 'Ya, pintu depan dan belakang terkunci'
        },
        {
          id: 'q13',
          label: 'Apakah panel kiri dan kanan rak server terkunci?',
          note: 'Ruangan Server dan Rak Server harus dalam keadaan terkunci dan kunci disimpan di GA/Security',
          options: ['Ya, panel kiri dan kanan terkunci', 'Hanya panel kiri yang terkunci', 'Hanya panel kanan yang terkunci', 'Kedua panel tidak terkunci'],
          answer: 'Ya, panel kiri dan kanan terkunci'
        },
        {
          id: 'q14',
          label: 'Apakah area ruang server terkunci?',
          options: ['Ya', 'Tidak', 'Tidak Ada Ruangan Server'],
          answer: 'Ya'
        },
        {
          id: 'q15',
          label: 'Apakah kunci berada di pihak GA/Security?',
          options: ['Ya', 'Tidak', 'Tidak Ada Ruangan Server'],
          answer: 'Ya'
        },
        {
          id: 'q16',
          label: 'Apakah seluruh kabel power tertata dan terpasang?',
          note: 'Kabel Power tertata Rapih di bagian Depan, Belakang dan Samping',
          options: ['Ya', 'Tidak'],
          answer: 'Ya'
        },
        {
          id: 'q17',
          label: 'Apakah seluruh kabel LAN tertata dan terpasang?',
          options: ['Ya', 'Tidak'],
          answer: 'Ya'
        },
        {
          id: 'q18',
          label: 'Apakah seluruh kabel LAN diberi label?',
          note: 'Kabel LAN tertata Rapih di bagian Depan, Belakang dan Samping',
          options: ['Ya', 'Tidak'],
          answer: 'Ya'
        },
        {
          id: 'q19',
          label: 'Apakah kabel power dan kabel data diposisikan terpisah?',
          note: 'kabel LAN dan Power tidak dalam satu ikatan',
          options: ['Ya', 'Tidak'],
          answer: 'Ya'
        }
      ]
    },
    {
      page: 5,
      title: 'Section',
      questions: [
        { id: 'q20', label: 'Apakah AC berfungsi dalam keadaan normal di dalam ruang server dan tidak terdapat kebocoran?', options: ['Ya', 'Tidak'], answer: 'Ya' },
        { id: 'q21', label: 'Apakah kondisi di dalam ruang server bersih dan tidak terdapat barang yang tidak digunakan disimpan?', options: ['Ya', 'Tidak'], answer: 'Ya' },
        { id: 'q22', label: 'Apakah stop kontak yang digunakan menggunakan extension?', note: 'tidak boleh menggunakan extension', options: ['Ya', 'Tidak'], answer: 'Ya' },
        { id: 'q23', label: 'Apakah kriteria grounding kelistrikan sesuai rekomendasi GA?', options: ['Ya', 'Tidak'], answer: 'Ya' },
        { id: 'q24', label: 'Suhu di dalam ruang server di kisaran 18°C s.d. 24°C', options: ['Ya', 'Tidak'], answer: 'Ya' },
        { id: 'q25', label: 'Kelembaban di dalam ruang server di kisaran 45% - 65%', options: ['Ya', 'Tidak'], answer: 'Ya' },
        { id: 'q26', label: 'Apakah terdapat APAR di dekat area ruang server?', options: ['Ya', 'Tidak'], answer: 'Ya' },
        { id: 'q27', label: 'Apakah APAR dilakukan maintenance sesuai dengan kartu yang terdapat di APAR?', note: 'Untuk APAR yang belum dilakukan maintenance mohon untuk di follow up ke pihak Cabang', options: ['Ya', 'Tidak'], answer: 'Ya' },
        { id: 'q28', label: 'Apakah terdapat CCTV yang memantau area ruang server?', options: ['Ya', 'Tidak'], answer: 'Ya' },
        { id: 'q29', label: 'Apakah tipe seluruh perangkat infrastruktur IT yang digunakan sesuai standar?', options: ['Ya', 'Tidak'], answer: 'Ya' },
        { id: 'q30', label: 'Apakah lampu indikator seluruh perangkat infrastruktur IT menyala dan berfungsi dalam keadaan normal?', options: ['Ya', 'Tidak'], answer: 'Ya' },
        { id: 'q31', label: 'Apakah kipas pendingin dan sensor seluruh perangkat infrastruktur IT (jika ada) berfungsi dalam keadaan normal?', options: ['Ya', 'Tidak'], answer: 'Ya' },
        { id: 'q32', label: 'Jarak antar perangkat minimal 2U (3.5")', note: 'jika space tidak mencukupi, ajukan penggunaan rak terpisah (provide Wallmount rack)', options: ['Ya', 'Tidak'], answer: 'Ya' }
      ]
    },
    {
      page: 6,
      title: 'Section',
      questions: [
        { id: 'q33', label: 'Apakah poster aturan-aturan hanya berasal dari CIS&T?', note: 'Pastikan tidak ada poster aturan-aturan yang bukan berasal dari CIS&T', options: ['Ya', 'Tidak'], answer: 'Ya' },
        { id: 'q34', label: 'Apakah tidak terdapat data pribadi di ruang server?', options: ['Ya', 'Tidak'], answer: 'Ya' },
        { id: 'q35', label: 'Apakah tidak terdapat bahan mudah terbakar di ruang server?', options: ['Ya', 'Tidak'], answer: 'Ya' },
        { id: 'q36', label: 'Apakah tidak terdapat perangkat IT yang aktif yang dalam kondisi unmount dan diletakkan di lantai?', options: ['Ya', 'Tidak'], answer: 'Ya' }
      ]
    }
  ];

  function cleanText(value) {
    return String(value == null ? '' : value).replace(/[\u0000-\u001f\u007f]/g, '').trim();
  }

  function answerKey(value) {
    return cleanText(value).toLowerCase().replace(/[&+]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function matchOption(options, answer) {
    var cleanAnswer = cleanText(answer);
    if (!cleanAnswer) return '';
    var exact = options.filter(function (option) { return cleanText(option) === cleanAnswer; })[0];
    if (exact) return exact;
    var key = answerKey(cleanAnswer);
    return options.filter(function (option) { return answerKey(option) === key; })[0] || '';
  }

  function normalizeBranchCode(value) {
    return cleanText(value).toLowerCase();
  }

  var IDENTITY_NUMBERS = { area: '1', branchName: '2', branchCode: '3', tier: '4' };

  function numberedLabel(question) {
    var label = String(question.label || '');
    if (/^\s*\d+\s*[\.\)]/.test(label)) return label;
    var match = String(question.id || '').match(/^q(\d+)$/);
    var number = match ? match[1] : IDENTITY_NUMBERS[question.id];
    return number ? number + '. ' + label : label;
  }

  function createTemplate(branchCode, profile) {
    var sourceProfile = profile || {};
    var pages = PAGES.map(function (source) {
      return {
        page: source.page,
        title: source.title,
        questions: source.questions.map(function (question) {
          return {
            id: question.id,
            label: numberedLabel(question),
            note: question.note || '',
            kind: question.kind || 'question',
            options: (question.options || []).slice(),
            answer: question.answer || '',
            answerIndex: (question.options || []).indexOf(question.answer || '')
          };
        })
      };
    });
    return {
      branchCode: normalizeBranchCode(branchCode),
      profile: {
        area: cleanText(sourceProfile.area),
        branchName: cleanText(sourceProfile.branchName),
        branchCode: normalizeBranchCode(sourceProfile.branchCode || branchCode),
        tier: cleanText(sourceProfile.tier)
      },
      pages: pages,
      savedAt: Date.now()
    };
  }

  function normalizeTemplate(value) {
    var source = value || {};
    var template = createTemplate(source.branchCode);
    var savedPages = Array.isArray(source.pages) ? source.pages : [];
    template.pages.forEach(function (page) {
      var savedPage = savedPages.filter(function (item) {
        return item && Number(item.page) === page.page;
      })[0];
      var savedQuestions = savedPage && Array.isArray(savedPage.questions) ? savedPage.questions : [];
      page.questions.forEach(function (question) {
        var savedQuestion = savedQuestions.filter(function (item) {
          return item && item.id === question.id;
        })[0];
        if (savedQuestion) {
          var savedIndex = Number(savedQuestion.answerIndex);
          if (Number.isInteger(savedIndex) && savedIndex >= 0 && savedIndex < question.options.length) {
            question.answer = question.options[savedIndex];
          } else {
            var matched = matchOption(question.options, savedQuestion.answer);
            if (matched) question.answer = matched;
          }
        }
        question.answerIndex = question.options.indexOf(question.answer);
      });
    });
    var savedProfile = source.profile || {};
    template.profile.area = cleanText(savedProfile.area);
    template.profile.branchName = cleanText(savedProfile.branchName);
    template.profile.branchCode = normalizeBranchCode(savedProfile.branchCode || source.branchCode);
    template.profile.tier = cleanText(savedProfile.tier);
    template.savedAt = Number(source.savedAt) || template.savedAt;
    return template;
  }

  function normalizeTemplates(value) {
    var source = Array.isArray(value) ? value : [];
    var seen = {};
    var result = [];
    source.forEach(function (item) {
      var template = normalizeTemplate(item);
      if (!template.branchCode || seen[template.branchCode]) return;
      seen[template.branchCode] = true;
      result.push(template);
    });
    return result;
  }

  function validateTemplate(template) {
    var clean = normalizeTemplate(template);
    var errors = {};
    if (!clean.branchCode) errors.branchCode = 'Kode Cabang wajib diisi.';
    if (clean.pages.length !== 6) errors.pages = 'Template harus memiliki 6 halaman.';
    return { valid: Object.keys(errors).length === 0, errors: errors, value: clean };
  }

  NS.ServerRoomTemplate = {
    PAGES: PAGES,
    normalizeBranchCode: normalizeBranchCode,
    create: createTemplate,
    normalize: normalizeTemplate,
    normalizeTemplates: normalizeTemplates,
    validate: validateTemplate
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
