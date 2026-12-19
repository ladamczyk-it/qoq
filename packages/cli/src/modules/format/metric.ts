// The metric line both format engines report.
export const metricOf = (unformatted: number, unparsable: number, fix: boolean): string =>
  [
    `${unformatted} ${fix ? 'formatted' : 'unformatted'}`,
    ...(unparsable > 0 ? [`${unparsable} unparsable`] : []),
  ].join(', ');
