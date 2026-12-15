// One shared ECharts theme + helpers. Allowed: bars (incl. diverging), stacked bars, lines/areas,
// heatmaps, donuts, simple timelines. Banned: scatter, bubble, radar, 3D, dual-axis.
import * as echarts from 'echarts/core';
import { BarChart, LineChart, PieChart, CustomChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, LegendComponent, DataZoomComponent, MarkLineComponent, MarkAreaComponent, GraphicComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { C } from './palette';
import { tooltipHtml, type TipContent } from '../components/charts/ChartBase';

echarts.use([BarChart, LineChart, PieChart, CustomChart, GridComponent, TooltipComponent, LegendComponent, DataZoomComponent, MarkLineComponent, MarkAreaComponent, GraphicComponent, CanvasRenderer]);

const axisLabel = { color: C.axis, fontSize: 11, fontFamily: 'Rubik', hideOverlap: true };

export const THEME_NAME = 'beas';
echarts.registerTheme(THEME_NAME, {
  color: [C.brand, C.pink, '#14B8A6', C.mixed, C.violet, '#06B6D4', '#84CC16', C.sell, C.midcap150, '#A855F7', C.buy, '#FB923C'],
  backgroundColor: 'transparent',
  textStyle: { fontFamily: 'Rubik, system-ui, sans-serif', color: C.slate },
  animationDuration: 800,
  animationDurationUpdate: 500,
  animationEasing: 'cubicOut',
  legend: {
    top: 0,
    left: 0,
    icon: 'roundRect',
    itemWidth: 10,
    itemHeight: 10,
    itemGap: 16,
    textStyle: { color: C.slate, fontSize: 12, fontFamily: 'Rubik' },
  },
  categoryAxis: {
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel,
    splitLine: { show: false },
  },
  valueAxis: {
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel,
    splitLine: { show: true, lineStyle: { color: C.line, type: 'dashed' } },
  },
  timeAxis: {
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel,
    splitLine: { show: false },
  },
  tooltip: {
    confine: true,
    backgroundColor: 'transparent',
    borderWidth: 0,
    padding: 0,
    extraCssText: 'box-shadow:none;border-radius:12px;',
    axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(99,102,241,0.06)' }, lineStyle: { color: C.line } },
  },
  bar: { itemStyle: { borderRadius: [4, 4, 0, 0] } },
  line: { symbol: 'none', smooth: false, lineStyle: { width: 2 } },
});

export { echarts };

/** Shared tooltip block: fdc-style HTML card, confined to the chart. */
export function htmlTooltip(build: (params: unknown) => TipContent | null, trigger: 'axis' | 'item' = 'axis') {
  return {
    trigger,
    confine: true,
    backgroundColor: 'transparent',
    borderWidth: 0,
    padding: 0,
    extraCssText: 'box-shadow:none;white-space:normal;',
    formatter: (p: unknown) => {
      const c = build(p);
      return c ? tooltipHtml(c) : '';
    },
  };
}

/** Category-axis label interval so at most `max` labels show. */
export const thinInterval = (n: number, max = 7) => Math.max(0, Math.ceil(n / max) - 1);

/** Hover: the hovered series stays bright, the rest fade. Spread into every series. */
export const focusSeries = { emphasis: { focus: 'series' as const }, blur: { itemStyle: { opacity: 0.35 }, lineStyle: { opacity: 0.35 } } };

/** A standard grid that leaves room for the top legend. */
export const baseGrid = { left: 8, right: 8, top: 36, bottom: 8, containLabel: true };

/** A small label pinned to the top-left inside a chart panel, e.g. "Fear meter" / "Our trades per month". */
export function panelLabel(text: string, left: number, top: number) {
  return {
    type: 'text',
    left: left + 8,
    top: top + 6,
    z: 30,
    silent: true,
    style: { text, fill: C.slate, font: '700 11px Rubik, sans-serif', backgroundColor: 'rgba(255,255,255,0.88)', padding: [3, 6], borderRadius: 4 },
  };
}
