const SKELETON_NAME_WIDTHS = [72, 54, 64, 48, 80, 58, 44, 68, 52, 62];
// "Oct 27 14:05" ≈ 68px, "Oct 7 09:05" ≈ 62px at 12px Inter
const SKELETON_DATE_WIDTHS = [68, 62, 66];
const ACTION_COUNT = 4;

function skeletonBar(width: string): HTMLSpanElement {
  const bar = document.createElement('span');
  bar.className = 'sk';
  bar.style.width = width;
  return bar;
}

/** Placeholder rows whose cells mirror dataRow's classes, alignment and content widths. */
export function skeletonRows(rows: number): HTMLTableRowElement[] {
  return Array.from({ length: rows }, (_, i) => {
    const tr = document.createElement('tr');
    tr.setAttribute('aria-hidden', 'true');

    const name = document.createElement('td');
    name.append(skeletonBar(`${SKELETON_NAME_WIDTHS[i % SKELETON_NAME_WIDTHS.length]}%`));

    const updated = document.createElement('td');
    updated.className = 'num date';
    updated.append(skeletonBar(`${SKELETON_DATE_WIDTHS[i % SKELETON_DATE_WIDTHS.length]}px`));

    const created = document.createElement('td');
    created.className = 'num date';
    created.append(skeletonBar(`${SKELETON_DATE_WIDTHS[(i + 1) % SKELETON_DATE_WIDTHS.length]}px`));

    const act = document.createElement('td');
    act.className = 'num act';
    const group = document.createElement('span');
    group.className = 'sk-acts';
    for (let n = 0; n < ACTION_COUNT; n++) {
      const btn = document.createElement('span');
      btn.className = 'sk sq';
      group.append(btn);
    }
    act.append(group);

    tr.append(name, updated, created, act);
    return tr;
  });
}