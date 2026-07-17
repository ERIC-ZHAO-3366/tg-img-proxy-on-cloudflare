(function () {
  var gallery = document.getElementById('gallery');
  var lightbox = document.getElementById('lightbox');
  var lbImg = document.getElementById('lb-img');
  var lbCaption = document.getElementById('lb-caption');
  var lbClose = document.getElementById('lb-close');
  var btnCopyUrl = document.getElementById('btn-copy-url');
  var btnCopyMd = document.getElementById('btn-copy-md');
  var btnOpen = document.getElementById('btn-open');
  var searchInput = document.getElementById('search');

  var allImages = [];
  var currentFile = '';

  function escapeHtml(s) {
    var d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
  }

  function toAbsolute(path) {
    return new URL(path, window.location.href).href;
  }

  function mediaUrl(img) {
    return '/media/' + img.id + '.' + img.extension;
  }

  function render(items) {
    if (!items.length) {
      gallery.innerHTML = '<div class="empty">暂无图片</div>';
      return;
    }
    gallery.innerHTML = items.map(function (img) {
      var url = mediaUrl(img);
      return '<div class="gallery-item" data-file="' + escapeHtml(url) + '" data-caption="' + escapeHtml(img.caption) + '">'
        + '<img src="' + escapeHtml(url) + '" alt="' + escapeHtml(img.caption) + '" loading="lazy">'
        + (img.caption ? '<div class="caption">' + escapeHtml(img.caption) + '</div>' : '')
        + '</div>';
    }).join('');
  }

  function openLightbox(file, caption) {
    currentFile = file;
    lbImg.src = file;
    lbCaption.textContent = caption;
    lightbox.classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  function closeLightbox() {
    lightbox.classList.remove('active');
    document.body.style.overflow = '';
  }

  function flashBtn(btn) {
    btn.classList.add('copied');
    var orig = btn.textContent;
    btn.textContent = '\u2713';
    setTimeout(function () {
      btn.classList.remove('copied');
      btn.textContent = orig;
    }, 1200);
  }

  gallery.addEventListener('click', function (e) {
    var item = e.target.closest('.gallery-item');
    if (!item) return;
    openLightbox(item.dataset.file, item.dataset.caption);
  });

  lbClose.addEventListener('click', closeLightbox);
  lightbox.querySelector('.lightbox-backdrop').addEventListener('click', closeLightbox);

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && lightbox.classList.contains('active')) closeLightbox();
  });

  btnCopyUrl.addEventListener('click', function () {
    navigator.clipboard.writeText(toAbsolute(currentFile)).then(function () { flashBtn(btnCopyUrl); });
  });

  btnCopyMd.addEventListener('click', function () {
    var url = toAbsolute(currentFile);
    var caption = lbCaption.textContent || 'image';
    navigator.clipboard.writeText('![' + caption + '](' + url + ')').then(function () { flashBtn(btnCopyMd); });
  });

  btnOpen.addEventListener('click', function () {
    window.open(toAbsolute(currentFile), '_blank');
  });

  var debounceTimer;
  searchInput.addEventListener('input', function () {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(function () {
      var q = searchInput.value.toLowerCase().trim();
      if (!q) { render(allImages); return; }
      render(allImages.filter(function (img) { return img.caption.toLowerCase().indexOf(q) !== -1; }));
    }, 200);
  });

  fetch('api/data.json')
    .then(function (r) { return r.json(); })
    .then(function (data) {
      allImages = data.images || [];
      render(allImages);
    })
    .catch(function () {
      gallery.innerHTML = '<div class="empty">加载失败，请刷新重试</div>';
    });
})();
