/** Settings page dictionary. */
export const zh = {
  'settingsPage.subtitle': '显示、存储与备份；所有修改立即保存。',
  'settingsPage.displayHint': '修改后立即保存，并影响所有页面的显示。',
  'settingsPage.defaultViewHint': '打开计划本时默认进入的页面。',
  'settingsPage.dateFormatHint': '任务、日报与导出中使用的日期写法。',
  'settingsPage.timeFormatHint': '任务时间与时间戳的显示方式。',

  'settingsPage.storageHint': '数据保存在本地 JSON 文档中。修改存储目录会把当前数据复制到新目录，旧文件保留；留空表示使用 DSH 数据目录。',
  'settingsPage.stateFileNow': '当前数据文件',
  'settingsPage.stateDirCurrent': '当前设置：{path}',
  'settingsPage.stateDirDefault': '当前设置：默认位置（DSH 数据目录）',
  'settingsPage.stateDirPlaceholder': '例如 D:\\planbook-data（留空使用默认位置）',
  'settingsPage.topicsRootPlaceholder': '例如 D:\\research\\topics',
  'settingsPage.backupDirPlaceholder': '例如 D:\\planbook-backups',
  'settingsPage.browse': '浏览…',

  'settingsPage.status.todo': '已安排但还没开始；过期后显示为逾期，不会自动变成未完成。',
  'settingsPage.status.doing': '已经开始执行，计入待推进。',
  'settingsPage.status.done': '已完成，是完成率的分子。',
  'settingsPage.status.missed': '到期没有完成，由你手动标记；计入已计划但不算完成。',
  'settingsPage.status.canceled': '主动放弃，不计入完成率的分母。',
  'settingsPage.noteRule': '状态与备注分开保存，各自记录更新时间：改状态不会覆盖备注，改备注也不会改状态。',
  'settingsPage.occurrenceRule': '常规计划的每一天都是独立记录；修改某一天只影响那一天。',

  'settingsPage.backupHint': '导出内容包含课题、常规计划、任务、执行备注与日报，可用于迁移或存档。',
  'settingsPage.restoreFileHint': '选择本插件导出的 JSON 备份；恢复前会自动保留当前数据文件的副本。',
  'settingsPage.badBackup': '这个文件不是有效的计划本备份（缺少 state 或数据字段）。',
  'settingsPage.readFailed': '读取文件失败，请重新选择。',
  'settingsPage.reading': '读取中…',
  'settingsPage.backupBusy': '导出中…',

  'settingsPage.version': '版本',
  'settingsPage.dataCountsLabel': '当前数据',
  'settingsPage.dataCounts': '{topics} 个课题 · {routines} 个常规计划 · {tasks} 个临时任务',
};

export const en = {
  'settingsPage.subtitle': 'Display, storage and backups; every change saves immediately.',
  'settingsPage.displayHint': 'Changes save immediately and affect how every page is shown.',
  'settingsPage.defaultViewHint': 'The page Planbook opens on.',
  'settingsPage.dateFormatHint': 'Date style used in tasks, daily logs and exports.',
  'settingsPage.timeFormatHint': 'How task times and timestamps are shown.',

  'settingsPage.storageHint': 'Data lives in a local JSON document. Changing the folder copies the current data there and keeps the old file; leave it empty to use the DSH data directory.',
  'settingsPage.stateFileNow': 'Current data file',
  'settingsPage.stateDirCurrent': 'Current: {path}',
  'settingsPage.stateDirDefault': 'Current: default location (DSH data directory)',
  'settingsPage.stateDirPlaceholder': 'e.g. D:\\planbook-data (empty = default)',
  'settingsPage.topicsRootPlaceholder': 'e.g. D:\\research\\topics',
  'settingsPage.backupDirPlaceholder': 'e.g. D:\\planbook-backups',
  'settingsPage.browse': 'Browse…',

  'settingsPage.status.todo': 'Planned but not started; once its date passes it is shown as overdue, not automatically unfinished.',
  'settingsPage.status.doing': 'Already started, counted as open.',
  'settingsPage.status.done': 'Finished; the numerator of the completion rate.',
  'settingsPage.status.missed': 'Ended without finishing, declared by you; counted as planned but not completed.',
  'settingsPage.status.canceled': 'Intentionally dropped; excluded from the completion-rate denominator.',
  'settingsPage.noteRule': 'Status and note are stored separately with their own timestamps: changing one never overwrites the other.',
  'settingsPage.occurrenceRule': 'Every date of a recurring plan is its own record; editing one date affects only that date.',

  'settingsPage.backupHint': 'The export contains topics, recurring plans, tasks, execution notes and daily logs — useful for migration or archiving.',
  'settingsPage.restoreFileHint': 'Pick a JSON backup exported by this plugin; the current data file is copied aside before restoring.',
  'settingsPage.badBackup': 'This file is not a valid Planbook backup (missing state or data fields).',
  'settingsPage.readFailed': 'Could not read the file. Pick it again.',
  'settingsPage.reading': 'Reading…',
  'settingsPage.backupBusy': 'Exporting…',

  'settingsPage.version': 'Version',
  'settingsPage.dataCountsLabel': 'Current data',
  'settingsPage.dataCounts': '{topics} topics · {routines} recurring plans · {tasks} one-off tasks',
};