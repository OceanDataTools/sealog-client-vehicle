// The colors that charts and the map draw with, from $chart-colors in assets/scss/_theme.scss
export const themeColor = (name) => getComputedStyle(document.documentElement).getPropertyValue(`--chart-${name}`).trim()

const axis = () => ({
  gridLineColor: themeColor('line'),
  labels: { style: { color: themeColor('label') } },
  lineColor: themeColor('line'),
  minorGridLineColor: themeColor('line'),
  tickColor: themeColor('line'),
  title: { style: { color: themeColor('title') } }
})

const highchartsTheme = () => ({
  colors: [themeColor('depth')],
  chart: { backgroundColor: 'transparent', plotBorderColor: themeColor('line') },
  xAxis: axis(),
  yAxis: { ...axis(), tickWidth: 1 },
  navigation: { buttonOptions: { symbolStroke: themeColor('line'), theme: { fill: themeColor('button') } } }
})

// For a chart to call before it's drawn. Not when this file loads, as the styles may not be there yet.
let applied = false
export const applyChartTheme = (Highcharts) => {
  if (!applied) {
    Highcharts.setOptions(highchartsTheme())
    applied = true
  }
}
