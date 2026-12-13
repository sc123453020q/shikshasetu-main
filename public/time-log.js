/** Append the teacher's optional workload diary to the overview. */
export function renderTimeLog(ctx, host) {
  if (!host || ctx.user.role !== 'teacher') return;
  const t = ctx.t;
  const card = document.createElement('section');
  card.className = 'op-panel op-space';
  card.innerHTML = `<details class="op-pad">
    <summary><strong>${t('Daily recording time','দৈনিক নথিভুক্তির সময়')}</strong></summary>
    <p class="op-sub">${t('Optional. Count only the extra minutes spent recording classroom information. Exclude teaching and assessment.','ঐচ্ছিক। শুধু শ্রেণিকক্ষের তথ্য নথিভুক্ত করার জন্য ব্যয় করা অতিরিক্ত মিনিট লিখুন। পাঠদান ও মূল্যায়নের সময় বাদ দিন।')}</p>
    <form class="entry-form"><label>${t('Date (India)','তারিখ (ভারত)')}<input name="date" type="date" required></label>
      <label>${t('Minutes spent recording','নথিভুক্তির সময় (মিনিট)')}<input name="minutes" type="number" inputmode="numeric" min="0" max="1440" step="1" placeholder="0" required></label>
      <p class="op-sub" data-entry-status aria-live="polite"></p>
      <button type="submit" class="op-button"></button>
    </form></details>`;
  const form = card.querySelector('form');
  const date = form.elements.date, minutes = form.elements.minutes;
  const button = form.querySelector('button'), status = form.querySelector('[data-entry-status]');
  date.max = ctx.view.today;
  date.value = ctx.view.today;
  function selectEntry() {
    const row = (ctx.view.logging || []).find(r => r.date === date.value);
    minutes.value = row ? String(row.seconds / 60) : '';
    status.textContent = row
      ? t('A value is saved for this date. You can update it.','এই তারিখে একটি মান সংরক্ষিত আছে। আপনি তা বদলাতে পারেন।') : '';
    button.textContent = row ? t('Update time','সময় বদলান') : t('Save time','সময় সংরক্ষণ করুন');
  }
  date.addEventListener('change',selectEntry);
  selectEntry();
  form.addEventListener('submit',async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    button.disabled = true;
    try {
      await ctx.mutate('logTime', {date:date.value,minutes:minutes.valueAsNumber});
      ctx.notice(t('Recording time saved.','নথিভুক্তির সময় সংরক্ষিত হয়েছে।'));
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
  host.append(card);
}
