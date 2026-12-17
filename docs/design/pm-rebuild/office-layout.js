function officeOverviewLayout(heading, metrics, priorities, supportingPanels, portfolio = false) {
  if (portfolio) return `<div class="pm-office office-overview office-all">${heading}<div class="office-layout">${priorities}${supportingPanels}</div></div>`;
  return `<div class="pm-office office-overview">${heading}${metrics}
    <div class="office-layout">${priorities}
    <div class="stack">${supportingPanels}</div></div></div>`;
}
