import { useState } from 'react';
import type { ReactNode } from 'react';

export interface TabDef { label: string; node: ReactNode }

// Shows a tab bar on top and the selected page below it
export default function TabbedPage({ tabs }: { tabs: TabDef[] }): ReactNode {
  const [i, setI] = useState(0);
  const cur = tabs[Math.min(i, tabs.length - 1)];
  return (
    <>
      <div className="att-inline" style={{ marginBottom: 10 }}>
        {tabs.map((t, n) => (
          <button key={t.label} type="button" className={n === i ? 'primary' : 'mini'} onClick={() => setI(n)}>
            {t.label}
          </button>
        ))}
      </div>
      {cur.node}
    </>
  );
}