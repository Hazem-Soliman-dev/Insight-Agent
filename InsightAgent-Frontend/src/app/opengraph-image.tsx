import { ImageResponse } from 'next/og';

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 72px',
          backgroundColor: '#09090b',
          backgroundImage:
            'radial-gradient(circle at 20% 15%, rgba(99, 102, 241, 0.28), transparent 45%), radial-gradient(circle at 85% 80%, rgba(6, 182, 212, 0.2), transparent 45%)',
          color: '#f4f4f5',
          fontFamily: 'sans-serif',
        }}
      >
        {/* Top brand badge */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '14px',
              background: 'linear-gradient(135deg, #6366f1, #a855f7, #ec4899)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '28px',
              fontWeight: 900,
              color: '#ffffff',
            }}
          >
            IA
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ fontSize: '30px', fontWeight: 800, letterSpacing: '-0.02em' }}>
              InsightAgent
            </span>
            <span
              style={{
                fontSize: '14px',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.1em',
                color: '#a5b4fc',
                background: 'rgba(99, 102, 241, 0.16)',
                border: '1px solid rgba(99, 102, 241, 0.35)',
                padding: '6px 14px',
                borderRadius: '999px',
              }}
            >
              Agentic BI
            </span>
          </div>
        </div>

        {/* Center headline */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '940px' }}>
          <div
            style={{
              fontSize: '62px',
              fontWeight: 900,
              lineHeight: 1.08,
              letterSpacing: '-0.03em',
              color: '#fafafa',
            }}
          >
            Transform Raw CSV Data Into Actionable Intelligence
          </div>
          <div style={{ fontSize: '24px', color: '#a1a1aa', lineHeight: 1.4 }}>
            Upload CSVs  →  Ask in Plain English  →  Read-Only SQL, Interactive Charts &amp; Reports
          </div>
        </div>

        {/* Bottom feature pills */}
        <div style={{ display: 'flex', gap: '16px' }}>
          {[
            'Read-Only SQL Sandbox',
            'Auto JOINs & Follow-Ups',
            'CSV & PDF Exports',
            '5 Free Credits',
          ].map((label) => (
            <div
              key={label}
              style={{
                fontSize: '16px',
                fontWeight: 700,
                color: '#e4e4e7',
                background: 'rgba(24, 24, 27, 0.85)',
                border: '1px solid rgba(63, 63, 70, 0.8)',
                padding: '10px 20px',
                borderRadius: '12px',
              }}
            >
              {label}
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
