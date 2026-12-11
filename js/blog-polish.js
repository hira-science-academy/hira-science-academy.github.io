/* Blog polish (Dec 2026): marks which admission phase is open today, from the dates printed on the card.
   Cards read "10 November – 21 December 2026". Nothing is fetched; if a date cannot be read, the card is left as it is. */
(function () {
  var strip = document.querySelector('.art-dates');
  if (!strip) return;
  var today = new Date(); today.setHours(0, 0, 0, 0);
  function parse(txt, fallbackYear) {
    var m = txt.trim().match(/^(\d{1,2})\s+([A-Za-z]+)(?:\s+(\d{4}))?$/);
    if (!m) return null;
    var d = new Date(m[1] + ' ' + m[2] + ' ' + (m[3] || fallbackYear));
    return isNaN(d) ? null : d;
  }
  [].forEach.call(strip.children, function (card) {
    var dateP = card.querySelectorAll('p')[2];
    if (!dateP) return;
    var parts = dateP.textContent.split(/\s+[–-]\s+|\s+to\s+/);
    if (parts.length !== 2) return;
    var endYear = (parts[1].match(/\d{4}/) || [])[0];
    var end = parse(parts[1], endYear), start = parse(parts[0], endYear);
    if (!start || !end) return;
    if (start > end) start.setFullYear(start.getFullYear() - 1);
    if (today > end) card.classList.add('is-past');
    else if (today >= start) card.classList.add('is-now');
  });
})();
