'use strict';

/* load-tax-calculator: calculation and result building only.
   Design: assets/tools-ui.css (+ assets/tools-parts.css, assets/calc/load-tax-calculator.css). Helpers: assets/tools-common.js. */
(function () {
        const { trackEvent, parseNum, showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'load-tax-calculator';
    // Reverted to 0.1304 to ensure exactly Rs 13.04 is deducted on Rs 100 (Result: Rs 86.96)
    const TAX_RATE = 0.1304;

    const tabTax = document.getElementById('tab-tax');
    const tabPkg = document.getElementById('tab-package');
    const formTax = document.getElementById('form-tax-wrapper');
    const formPkg = document.getElementById('form-package-wrapper');
    const switchToPkgBtn = document.getElementById('switch-to-pkg-action');

    const rechargeInput = document.getElementById('rechargeAmount');
    const calcTaxBtn = document.getElementById('calc-tax-btn');
    const resetTaxBtn = document.getElementById('reset-tax-btn');

    const packageCostInput = document.getElementById('packageCost');
    const currentBalanceInput = document.getElementById('currentBalance');
    const calcPkgBtn = document.getElementById('calc-package-btn');
    const resetPkgBtn = document.getElementById('reset-package-btn');

    const resultPanel = document.getElementById('result-panel');
    const section = document.querySelector('section[aria-label="Calculator options"]');
    const answerLive = document.getElementById('answer-live');

    /* ---------- Reveal result (mobile-safe scroll, only on success) ---------- */
    const coarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;


    function announce(text) {
      if (!answerLive) return;
      answerLive.textContent = '';
      setTimeout(() => { answerLive.textContent = text; }, 60);
    }

    /* ---------- Copy answer ---------- */
    function copyText(text, btn) {
      const done = () => {
        const old = btn.textContent;
        btn.textContent = 'Copied ✓';
        btn.disabled = true;
        setTimeout(() => { btn.textContent = old; btn.disabled = false; }, 1400);
      };
      const fail = () => {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.top = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); done(); } catch (e) { /* noop */ }
        document.body.removeChild(ta);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(fail);
      } else {
        fail();
      }
    }

    /* ---------- Build answer-box HTML ---------- */
    function answerBox(heading, answerMainHtml, answerPlainText) {
      return `
        <div class="answer-box">
          <div class="answer-head">
            <span class="answer-heading">${heading}</span>
            <button type="button" class="copy-btn" data-copy="${answerPlainText.replace(/"/g, '&quot;')}" aria-label="Copy answer">Copy answer</button>
          </div>
          <div class="answer-value">${answerMainHtml}</div>
        </div>
      `;
    }

    /* ---------- Tab switching ---------- */
    function switchTab(isPkg) {
      hideResult(resultPanel);
      clearAllErrors(section);
      if (answerLive) answerLive.textContent = '';
      if (isPkg) {
        tabPkg.classList.add('active');
        tabTax.classList.remove('active');
        tabPkg.setAttribute('aria-selected', 'true');
        tabTax.setAttribute('aria-selected', 'false');
        formPkg.style.display = 'block';
        formTax.style.display = 'none';
        switchToPkgBtn.textContent = 'Calculate Balance After Tax';
      } else {
        tabTax.classList.add('active');
        tabPkg.classList.remove('active');
        tabTax.setAttribute('aria-selected', 'true');
        tabPkg.setAttribute('aria-selected', 'false');
        formTax.style.display = 'block';
        formPkg.style.display = 'none';
        switchToPkgBtn.textContent = 'Calculate Balance for Package';
      }
    }

    tabTax.addEventListener('click', () => switchTab(false));
    tabPkg.addEventListener('click', () => switchTab(true));
    switchToPkgBtn.addEventListener('click', () => switchTab(formPkg.style.display === 'none'));

    /* ---------- TAX calculation ---------- */
    function calculateTax() {
      clearAllErrors(section);
      const rechargeAmount = parseNum(rechargeInput.value);

      if (!Number.isFinite(rechargeAmount) || rechargeAmount <= 0) {
        showError(rechargeInput, 'Please enter a valid recharge amount.');
        trackEvent(CALC_NAME, 'invalid_tax_input');
        return; // no scroll on error
      }

      const taxAmount = rechargeAmount * TAX_RATE;
      const balanceAfterTax = rechargeAmount - taxAmount;
      // The credited balance pays for the service plus 19.5% sales tax on it.
      const finalUsableBalance = balanceAfterTax / 1.195;

      const answerHtml = answerBox(
        'Result',
        `PKR ${balanceAfterTax.toFixed(2)}`,
        `PKR ${balanceAfterTax.toFixed(2)} (Balance credited after tax)`
      );

      const html = answerHtml + `
        <div class="result-label" style="margin-top:0.25rem;">Balance Credited After Tax</div>
        <div class="avg-summary">
          <div class="avg-summary-unit">
            <div class="avg-summary-value">PKR ${rechargeAmount.toFixed(2)}</div>
            <div class="avg-summary-label">Recharge Amount</div>
          </div>
          <div class="avg-summary-unit">
            <div class="avg-summary-value">PKR ${taxAmount.toFixed(2)}</div>
            <div class="avg-summary-label">Tax Deducted</div>
          </div>
        </div>
        <details open class="steps-block" style="margin-top:1.25rem;">
          <summary>Show / Hide step-by-step working</summary>
          <div class="formula-label" style="margin:0.5rem 0;">Calculation Breakdown</div>
          <ol>
            <li>Recharge Amount: <strong>PKR ${rechargeAmount.toFixed(2)}</strong>.</li>
            <li>Applied Advance Income Tax Rate: <strong>13.04%</strong>.</li>
            <li>Tax Deducted = ${rechargeAmount.toFixed(2)} × 0.1304 = <strong>PKR ${taxAmount.toFixed(2)}</strong>.</li>
            <li>Balance Credited = ${rechargeAmount.toFixed(2)} − ${taxAmount.toFixed(2)} = <strong>PKR ${balanceAfterTax.toFixed(2)}</strong>.</li>
          </ol>
        </details>
        <div class="note-box" style="margin-top:1rem;">
          <strong>Note on Sales Tax:</strong> A further 19.5% sales tax applies when you use the balance. <br>
          Estimated usable balance after sales tax: <strong>PKR ${finalUsableBalance.toFixed(2)}</strong>.
        </div>
      `;

      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate_tax');
      announce(`Result: PKR ${balanceAfterTax.toFixed(2)} balance credited after tax.`);
    }

    /* ---------- PACKAGE calculation ---------- */
    function calculatePackageRecharge() {
      clearAllErrors(section);
      const pkgCost = parseNum(packageCostInput.value);
      const curBal = parseNum(currentBalanceInput.value) || 0;

      if (!Number.isFinite(pkgCost) || pkgCost <= 0) {
        showError(packageCostInput, 'Please enter a valid package cost.');
        trackEvent(CALC_NAME, 'invalid_pkg_input');
        return; // no scroll on error
      }

      if (!Number.isFinite(curBal) || curBal < 0) {
        showError(currentBalanceInput, 'Please enter a valid current balance (0 or more).');
        return; // no scroll on error
      }

      if (curBal >= pkgCost) {
        const answerHtml = answerBox(
          'Result',
          `PKR 0`,
          `PKR 0 (No recharge needed)`
        );
        const html = answerHtml + `
          <div class="result-label" style="margin-top:0.25rem;">No Recharge Needed</div>
          <details open class="steps-block" style="margin-top:1rem;">
            <summary>Show / Hide step-by-step working</summary>
            <ol style="margin-top:0.5rem;">
              <li>Package Cost: <strong>PKR ${pkgCost.toFixed(2)}</strong>.</li>
              <li>Current Balance: <strong>PKR ${curBal.toFixed(2)}</strong>.</li>
              <li>Your current balance already covers the package cost.</li>
            </ol>
          </details>
        `;
        showResult(resultPanel, html);
        trackEvent(CALC_NAME, 'package_no_recharge_needed');
        announce('Result: No recharge needed. Your balance already covers the package.');
        return;
      }

      const netNeeded = pkgCost - curBal;
      const grossRecharge = netNeeded / (1 - TAX_RATE);
      const taxDeducted = grossRecharge * TAX_RATE;

      const answerHtml = answerBox(
        'Result',
        `PKR ${Math.ceil(grossRecharge)} <small>(Exact: ${grossRecharge.toFixed(2)})</small>`,
        `PKR ${Math.ceil(grossRecharge)} (Exact: ${grossRecharge.toFixed(2)}) recharge required`
      );

      const html = answerHtml + `
        <div class="result-label" style="margin-top:0.25rem;">Recharge Required</div>
        <div class="avg-summary">
          <div class="avg-summary-unit">
            <div class="avg-summary-value">PKR ${pkgCost.toFixed(2)}</div>
            <div class="avg-summary-label">Package Cost</div>
          </div>
          <div class="avg-summary-unit">
            <div class="avg-summary-value">PKR ${taxDeducted.toFixed(2)}</div>
            <div class="avg-summary-label">Est. Tax Deduction</div>
          </div>
        </div>
                <details open class="steps-block" style="margin-top:1.25rem;">
          <summary>Show / Hide step-by-step working</summary>
          <div class="formula-label" style="margin:0.5rem 0;">Calculation Breakdown</div>
          <ol>
            <li>Package Cost: <strong>PKR ${pkgCost.toFixed(2)}</strong>.</li>
            <li>Current Balance: <strong>PKR ${curBal.toFixed(2)}</strong>.</li>
            <li>Amount Still Needed: <strong>PKR ${netNeeded.toFixed(2)}</strong>.</li>
            <li>Gross Recharge Required = ${netNeeded.toFixed(2)} ÷ (1 − 0.1304) = <strong>PKR ${grossRecharge.toFixed(2)}</strong>.</li>
            <li>Recommended Load: <strong>PKR ${Math.ceil(grossRecharge)}</strong> (rounded up to ensure sufficient balance).</li>
          </ol>
        </details>
        <div class="note-box" style="margin-top:1rem;">
          <strong>Note:</strong> This calculation accounts for the standard 13.04% advance income tax. If your network also applies sales tax before the package is purchased, you may need to load a slightly higher amount. Check your network's package purchase process for exact requirements.
        </div>
      `;

      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate_package');
      announce(`Result: Recharge required PKR ${Math.ceil(grossRecharge)}.`);
    }

    calcTaxBtn.addEventListener('click', calculateTax);
    calcPkgBtn.addEventListener('click', calculatePackageRecharge);

    /* Copy-button delegation (answer box) */
    resultPanel.addEventListener('click', (e) => {
      const btn = e.target.closest('.copy-btn');
      if (!btn) return;
      copyText(btn.getAttribute('data-copy') || '', btn);
    });

    /* ---------- Example chips ---------- */
    document.querySelectorAll('.example-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        if (formTax.style.display === 'none') switchTab(false);
        rechargeInput.value = chip.getAttribute('data-example');
        calculateTax();
      });
    });

    /* ---------- Resets ---------- */
    resetTaxBtn.addEventListener('click', () => {
      rechargeInput.value = '';
      clearAllErrors(section);
      hideResult(resultPanel);
      if (answerLive) answerLive.textContent = '';
    });

    resetPkgBtn.addEventListener('click', () => {
      packageCostInput.value = '';
      currentBalanceInput.value = '0';
      clearAllErrors(section);
      hideResult(resultPanel);
      if (answerLive) answerLive.textContent = '';
    });

    /* ---------- Enter key (desktop) fallback ---------- */
    section.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing || e.shiftKey) return;
      const t = e.target;
      if (t.tagName === 'TEXTAREA' || t.tagName === 'BUTTON' || t.tagName === 'A' || t.tagName === 'SUMMARY') return;
      e.preventDefault();
      // Route to the active tab's calculate button
      if (formPkg.style.display !== 'none') {
        calcPkgBtn.click();
      } else {
        calcTaxBtn.click();
      }
    });

    /* ---------- Mobile menu + back-to-top ---------- */
  })();
  
