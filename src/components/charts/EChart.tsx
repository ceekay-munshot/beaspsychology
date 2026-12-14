// Small React wrapper around ECharts: init with the shared theme, resize with the container, dispose on unmount.
import { useEffect, useRef } from 'react';
import { echarts, THEME_NAME } from '../../lib/echartsTheme';
import type { EChartsCoreOption } from 'echarts/core';

type Handler = (params: unknown) => void;

export function EChart({
  option,
  height = 280,
  className = '',
  onEvents,
  ariaLabel,
}: {
  option: EChartsCoreOption;
  height?: number;
  className?: string;
  onEvents?: Record<string, Handler>;
  ariaLabel?: string;
}) {
  const el = useRef<HTMLDivElement>(null);
  const chart = useRef<ReturnType<typeof echarts.init> | null>(null);

  useEffect(() => {
    if (!el.current) return;
    const c = echarts.init(el.current, THEME_NAME, { renderer: 'canvas' });
    chart.current = c;
    const ro = new ResizeObserver(() => c.resize());
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      c.dispose();
      chart.current = null;
    };
  }, []);

  useEffect(() => {
    chart.current?.setOption(option, { notMerge: true, lazyUpdate: true });
  }, [option]);

  useEffect(() => {
    const c = chart.current;
    if (!c || !onEvents) return;
    for (const [k, fn] of Object.entries(onEvents)) c.on(k, fn);
    return () => {
      for (const [k, fn] of Object.entries(onEvents)) c.off(k, fn);
    };
  }, [onEvents]);

  return <div ref={el} role="img" aria-label={ariaLabel} className={`w-full min-w-0 ${className}`} style={{ height }} />;
}
