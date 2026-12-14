import styles from "@/modules/reporting/presentation/dashboard.module.css";

export default function DashboardLoading() {
  return <div className={`page ${styles.dashboard}`} aria-busy="true" aria-label="Loading dashboard">
    <div><span className="eyebrow">Today</span><h1>Loading branch activity</h1><p className="page-description">Fetching current appointment and staff records.</p></div>
    <div className={styles.skeletonGrid} aria-hidden="true">{Array.from({ length: 5 }, (_, index) => <div className={styles.skeletonCard} key={index}/>)}</div>
    <div className={styles.contentGrid} aria-hidden="true"><div className={styles.skeletonPanel}/><div className={styles.skeletonPanel}/></div>
  </div>;
}
