import React from 'react';
import styles from './ScoreboardOfficeScreenshot.module.css';

const number = new Intl.NumberFormat('en-US');
const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const reportDate = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
const reportTime = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Los_Angeles' });
const regionOrder = ['BAY AREA', 'CEN-CALI', 'SAN DIEGO', 'SOUTHERN CALIFORNIA', 'VALLEY'];
const regionLabels = { 'SOUTHERN CALIFORNIA': 'SoCal', VALLEY: 'The Valley' };
const regionLabel = (region) => regionLabels[region] || region;
const officeOrder = (a, b) => String(a.office ?? '').localeCompare(String(b.office ?? ''), 'en', { numeric: true });

export function getScreenshotRegion(value) {
  const region = String(value ?? '').trim().replace(/\s+/g, ' ').toUpperCase();
  if (region === 'CEN-CAL' || region === 'KERN' || region === 'KERN COUNTY') return 'CEN-CALI';
  if (region === 'THE VALLEY') return 'VALLEY';
  return region || 'UNASSIGNED';
}

function addMetrics(total, row) {
  total.nb += Number(row.nb || 0);
  total.broker_fee += Number(row.broker_fee || 0);
}

function summarize(rows) {
  const total = { nb: 0, broker_fee: 0 };
  rows.forEach((row) => addMetrics(total, row));
  return { ...total, avg_broker_fee: total.nb ? total.broker_fee / total.nb : 0 };
}

function combineScores(rows, getKey) {
  const totals = new Map();
  for (const row of rows) {
    const region = getScreenshotRegion(row.region);
    const key = JSON.stringify([region, row.office, getKey(row)]);
    const total = totals.get(key) || { ...row, region, nb: 0, broker_fee: 0 };
    addMetrics(total, row);
    totals.set(key, total);
  }
  return Array.from(totals.values(), (row) => ({
    ...row,
    avg_broker_fee: row.nb ? row.broker_fee / row.nb : 0,
  }));
}

export function getScreenshotOffices(rows) {
  return combineScores(rows, () => null).sort(officeOrder);
}

function sortScores(rows) {
  return [...rows].sort((a, b) =>
    Number(b.nb || 0) - Number(a.nb || 0)
    || Number(b.broker_fee || 0) - Number(a.broker_fee || 0)
    || officeOrder(a, b)
    || String(a.agent_name ?? '').localeCompare(String(b.agent_name ?? ''))
  );
}

function MoneyCell({ value, metric, showBadge }) {
  const amount = Number(value || 0);
  const tone = metric === 'bf' ? styles.bf : styles.avg;
  return (
    <span role="cell" className={`${styles.metricCell} ${tone}`}>
      <span className={showBadge ? styles.moneyBadge : amount === 0 ? styles.zeroMoney : undefined}>
        {dollars.format(amount)}
      </span>
    </span>
  );
}

function MetricCells({ row, total = false }) {
  const sales = Number(row.nb || 0);
  const showBadge = sales > 0 || total;
  return <>
    <span role="cell" className={`${styles.metricCell} ${styles.nb} ${sales === 0 && !total ? styles.zeroNb : ''}`}>
      {number.format(sales)}
    </span>
    <MoneyCell metric="bf" value={row.broker_fee} showBadge={showBadge} />
    <MoneyCell metric="avg" value={row.avg_broker_fee} showBadge={showBadge} />
  </>;
}

function GridHeaders({ label }) {
  return (
    <div role="row" className={`${styles.gridRow} ${styles.gridHeader}`}>
      <span role="columnheader">{label}</span>
      <span role="columnheader" className={styles.metricCell}>NB</span>
      <span role="columnheader" className={`${styles.metricCell} ${styles.bf}`}>BF</span>
      <span role="columnheader" className={`${styles.metricCell} ${styles.avg}`}>AVG</span>
    </div>
  );
}

function ScoreLabel({ row, agent, position }) {
  return (
    <div role="rowheader" className={styles.rankLabel}>
      {position != null && <span className={styles.rank}>{position}</span>}
      <span>{agent ? row.agent_name || 'Unknown Agent' : row.office}</span>
      {agent && row.office && <small>{row.office}</small>}
    </div>
  );
}

function agentScores(agents, selectedRegion) {
  return combineScores(agents, (row) => row.agent_key ?? row.agent_name)
    .filter((row) => !selectedRegion || row.region === selectedRegion);
}

function boardTotals(snapshot, offices, selectedRegion) {
  return selectedRegion ? summarize(offices) : {
    nb: snapshot.company_nb,
    broker_fee: snapshot.company_broker_fee,
    avg_broker_fee: snapshot.company_avg_broker_fee,
  };
}

function Ranking({ title, rows, agent = false }) {
  return (
    <section className={styles.card}>
      <h3 className={styles.rankingTitle}>{title}</h3>
      <div role="table" className={`${styles.dataGrid} ${styles.rankingGrid}`} aria-label={title}>
        <GridHeaders label={agent ? 'Agent' : 'Office'} />
        <div role="rowgroup" className={styles.gridRows}>
          {rows.map((row, index) => (
            <div role="row" className={styles.gridRow} key={JSON.stringify([row.agent_key ?? row.agent_name, row.office, row.region])}>
              <ScoreLabel row={row} agent={agent} position={index + 1} />
              <MetricCells row={row} />
            </div>
          ))}
          {!rows.length && (
            <div role="row" className={styles.empty}>
              <span role="cell" aria-colspan={4}>No activity</span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function ScreenshotHeader({ snapshot, totals, title, logoSrc }) {
  const date = new Date(snapshot.report_date + 'T00:00:00Z');
  const time = new Date(snapshot.scoreboard_as_of);
  const hasTime = snapshot.scoreboard_as_of && Number.isFinite(time.getTime());

  return (
    <header className={styles.header}>
      {logoSrc && <img className={styles.logo} src={logoSrc} alt="Fiesta Auto Insurance" />}
      <div className={styles.heading}>
        <h2>{title}</h2>
        <p>{Number.isFinite(date.getTime()) ? reportDate.format(date) : snapshot.report_date}{hasTime && <> • As of {reportTime.format(time)} PT</>}</p>
      </div>
      <dl className={styles.summary}>
        <div><dt>NB</dt><dd>{number.format(Number(totals.nb || 0))}</dd></div>
        <div className={styles.bf}><dt>BF</dt><dd>{dollars.format(Number(totals.broker_fee || 0))}</dd></div>
        <div className={styles.avg}><dt>AVG</dt><dd>{dollars.format(Number(totals.avg_broker_fee || 0))}</dd></div>
      </dl>
    </header>
  );
}

export default function ScoreboardOfficeScreenshot({ data, region, logoSrc, scopeLabel }) {
  const { snapshot, offices = [], agents = [] } = data;
  if (!snapshot) return null;

  const selectedRegion = region ? getScreenshotRegion(region) : '';
  const scopedOffices = getScreenshotOffices(offices).filter((row) => !selectedRegion || row.region === selectedRegion);
  const scopedAgents = agentScores(agents, selectedRegion);
  const groups = new Map();
  for (const office of scopedOffices) {
    const rows = groups.get(office.region) || [];
    rows.push(office);
    groups.set(office.region, rows);
  }

  const orderedGroups = [...regionOrder.filter((name) => groups.has(name)),
    ...[...groups.keys()].filter((name) => !regionOrder.includes(name)).sort()];
  const totals = boardTotals(snapshot, scopedOffices, selectedRegion);
  const label = scopeLabel || (selectedRegion ? regionLabel(selectedRegion) : '');
  const title = label ? `${label} Scoreboard` : 'G&P Scoreboard';

  return (
    <section className={styles.board} aria-label="G&P office scoreboard screenshot">
      <ScreenshotHeader snapshot={snapshot} totals={totals} title={title} logoSrc={logoSrc} />
      <div className={styles.regions}>
        {orderedGroups.map((name) => {
          const rows = groups.get(name);
          return (
            <section key={name} className={styles.card}>
              <h3 className={styles.regionTitle}>{regionLabel(name)}</h3>
              <div role="table" className={styles.dataGrid} aria-label={regionLabel(name)}>
                <GridHeaders label="Office" />
                <div role="rowgroup" className={styles.gridRows}>
                  {rows.map((row) => (
                    <div role="row" className={styles.gridRow} key={row.office}>
                      <span role="rowheader">{row.office}</span>
                      <MetricCells row={row} />
                    </div>
                  ))}
                </div>
                <div role="row" className={`${styles.gridRow} ${styles.regionTotal}`}>
                  <span role="rowheader">Total</span>
                  <MetricCells row={summarize(rows)} total />
                </div>
              </div>
            </section>
          );
        })}
        {!orderedGroups.length && <p className={styles.empty}>No office activity for this report.</p>}
      </div>
      <div className={styles.leaders}>
        <Ranking title="Top 5 Offices" rows={sortScores(scopedOffices).slice(0, 5)} />
        <Ranking title="Top 5 Agents" rows={sortScores(scopedAgents).slice(0, 5)} agent />
      </div>
    </section>
  );
}

export function ScoreboardAgentScreenshot({ data, region, scopeLabel }) {
  const { snapshot, offices = [], agents = [] } = data;
  if (!snapshot) return null;

  const selectedRegion = region ? getScreenshotRegion(region) : '';
  const availableOffices = selectedRegion
    ? getScreenshotOffices(offices).filter((row) => row.region === selectedRegion)
    : [];
  const sortedAgents = sortScores(agentScores(agents, selectedRegion));
  const rowsPerCard = Math.max(1, Math.ceil(sortedAgents.length / 4));
  const cards = [];
  for (let start = 0; start < sortedAgents.length; start += rowsPerCard) {
    cards.push(sortedAgents.slice(start, start + rowsPerCard));
  }

  const label = scopeLabel || (selectedRegion ? regionLabel(selectedRegion) : '');
  const title = label ? `${label} Agent Scoreboard` : 'G&P Agent Scoreboard';

  return (
    <section className={`${styles.board} ${styles.agentBoard}`} aria-label="G&P agent scoreboard screenshot">
      <ScreenshotHeader snapshot={snapshot} totals={boardTotals(snapshot, availableOffices, selectedRegion)} title={title} />
      <p className={styles.agentCount}>
        {number.format(sortedAgents.length)} agent {sortedAgents.length === 1 ? 'entry' : 'entries'}
      </p>
      <div className={styles.agentLayout}>
        <div className={styles.agentCards}>
          {cards.map((rows, index) => {
            const start = index * rowsPerCard + 1;
            const label = `Agent entries ${start}–${start + rows.length - 1}`;
            return (
              <section className={styles.card} key={start}>
                <div role="table" className={`${styles.dataGrid} ${styles.agentGrid}`} aria-label={label}>
                  <GridHeaders label="Agent" />
                  <div role="rowgroup" className={styles.gridRows}>
                    {rows.map((row) => (
                      <div role="row" className={styles.gridRow} key={JSON.stringify([row.agent_key ?? row.agent_name, row.office, row.region])}>
                        <ScoreLabel row={row} agent />
                        <MetricCells row={row} />
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            );
          })}
          {!cards.length && <p className={styles.empty}>No agents for this report.</p>}
        </div>
        <div className={styles.agentLeaders}>
          <Ranking title="Top 5 Agents" rows={sortedAgents.slice(0, 5)} agent />
        </div>
      </div>
    </section>
  );
}
