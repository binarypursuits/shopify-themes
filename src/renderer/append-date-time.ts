const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
const clock =
  new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/**
 * Appends "Oct 27 14:05" to `parent`, with the time in a smaller, muted span.
 */
export function appendDateTime(parent: HTMLElement, iso: string): void {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    parent.append('—');
    return;
  }

  const time = document.createElement('span');
  time.className = 'muted time';
  time.textContent = clock.format(d);
  parent.append(`${shortDate.format(d)} `, time);
}