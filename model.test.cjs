"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { Timer, LIMITS, MODES, USAGE, CATEGORIES, initialTasks, taskSummary, groupTasks, validateTask, validateSteps, filledTaskSteps, canAddTaskStep, sameTaskDraftContent, taskAge, taskProgress, nextStep, daysBetween, formatTime } = require("./model.js");
const { sampleUsageSegments, sampleUsageSegmentsForDate, focusSpans, usageDaySummary, usagePeriodSummary, USAGE_PERIODS } = require("./model.js");
const { localDateKey, periodRange, initialFocusRecords, selectFocusRecords, focusSummary, focusTrend, focusBreakdown, monthActivity, exportFocusCsv } = require("./model.js");
const { completeTask, setTaskStep, reopenTask, groupCompletedTasks, completedTaskDate, selectCompletedTasks } = require("./model.js");
const { execFileSync } = require("node:child_process");
const { initialFocusItems, validateFocusItem, focusHourDistribution, validateProgress, initialProgressEntries, latestProjectProgress, allTimeFocusSummary } = require("./model.js");
const { initialDiaryEntries, selectDiaryEntries, trashedDiaryEntries, moveDiaryToTrash, restoreDiaryEntry, parseDiaryDateQuery, validateDiaryEntry, listDiaryDrafts } = require("./model.js");
const { JOB_ASSIST_STATUS, validateJobOpportunity, jobStage } = require("./model.js");

test("手动职位只记公司、岗位与备注，作为本人自述进入已沟通；旧草稿仍可读取", () => {
  const job = validateJobOpportunity({ id: "job-1", company: " 示例公司 ", position: " 产品经理 ", note: " 内推 ", status: JOB_ASSIST_STATUS.appliedSelfReported, createdAt: "2026-09-28T00:00:00.000Z" });
  assert.equal(job.company, "示例公司");
  assert.equal(job.note, "内推");
  assert.equal(job.source, "manual");
  assert.equal(jobStage(job), "contacted");
  assert.throws(() => validateJobOpportunity({ ...job, position: "" }), /岗位/);
  const legacy = validateJobOpportunity({ id: "old", company: "旧", position: "旧", message: "您好", status: JOB_ASSIST_STATUS.copied, createdAt: "2026-09-28T00:00:00.000Z" });
  assert.equal(jobStage(legacy), "prep");
});

const { AUTO_APPLY_LIMITS, defaultAutoApplySettings, parseKeywordList, salaryLowerK, autoApplyJobKey, validateAutoApplySettings, autoApplyDecision, simulateAutoApply } = require("./model.js");

test("自动投递规则与 Android 同口径：薪资、关键词、黑名单、去重、每日上限与试运行", () => {
  const card = { position: "Android 开发工程师", company: "示例科技", salary: "15-25K·13薪", city: "上海" };
  const day = "2026-10-22";
  const base = defaultAutoApplySettings();
  assert.equal(base.dailyLimit, 30);
  assert.equal(base.stepDelaySeconds, 1);
  assert.equal(AUTO_APPLY_LIMITS.maxDailyLimit, 100);
  assert.equal(salaryLowerK("15-25K·13薪"), 15);
  assert.equal(salaryLowerK("1-1.5万"), 10);
  assert.equal(salaryLowerK("7000-12000元"), 7);
  assert.equal(salaryLowerK("200-300元/天"), null);
  assert.deepEqual(parseKeywordList(" Java 开发，Kotlin;Kotlin "), ["Java 开发", "Kotlin"]);
  assert.equal(autoApplyDecision(card, base, [], day).apply, true);
  assert.equal(autoApplyDecision(card, { ...base, includeKeywords: ["iOS"] }, [], day).apply, false);
  assert.equal(autoApplyDecision(card, { ...base, minSalaryK: 16 }, [], day).reason, "薪资低于 16K");
  assert.equal(autoApplyDecision(card, { ...base, companyBlacklist: ["示例"] }, [], day).reason, "公司在黑名单「示例」");
  assert.equal(autoApplyDecision({ ...card, city: "" }, { ...base, city: "上海" }, [], day).reason, "未识别城市");
  const contacted = { jobKey: autoApplyJobKey(card), company: card.company, day: "2026-09-01", result: "contacted" };
  assert.equal(autoApplyDecision(card, base, [contacted], day).reason, "已沟通过");
  assert.equal(autoApplyDecision(card, base, [{ ...contacted, result: "failed" }], day).apply, true);
  assert.equal(autoApplyDecision(card, base, [{ jobKey: "other", company: "示例科技", day, result: "contacted" }], day).reason, "今天已联系过这家公司");
  assert.throws(() => validateAutoApplySettings({ dailyLimit: 101 }), /每日上限/);
  assert.throws(() => validateAutoApplySettings({ stepDelaySeconds: 0 }), /步骤间隔/);
  assert.throws(() => validateAutoApplySettings({ stepDelaySeconds: 31 }), /步骤间隔/);
  validateAutoApplySettings({ stepDelaySeconds: 1 });
  const cards = [card, { ...card, company: "另一家", salary: "20-30K" }, { ...card, company: "第三家", salary: "18-22K" }];
  const dry = simulateAutoApply(cards, base, [], day, true);
  assert.equal(dry.records.length, 0);
  assert.match(dry.stopReason, /未点击任何按钮/);
  const live = simulateAutoApply(cards, { ...base, dailyLimit: 2 }, [], day, false);
  assert.equal(live.records.length, 2);
  assert.match(live.stopReason, /今日上限 2 条/);
});

test("我的简历与 Android 同口径：关键词优先、默认兜底、单一默认、名称不重复、调整优先级", () => {
  const { pickResume, upsertResume, moveResume, sameCompany } = require("./model.js");
  const rules = [{ id: "a", name: "张三-Android", keywords: ["Android", "Kotlin"], isDefault: false }, { id: "b", name: "张三-后端.pdf", keywords: ["后端"], isDefault: false }];
  const withDefault = [...rules, { id: "c", name: "张三-通用", keywords: [], isDefault: true }];
  assert.equal(pickResume("产品经理", rules), null);
  assert.equal(pickResume("产品经理", withDefault), "张三-通用");
  assert.equal(pickResume("Java 后端", withDefault), "张三-后端.pdf");
  validateAutoApplySettings({ resumes: withDefault });
  assert.throws(() => validateAutoApplySettings({ resumes: [{ id: "x", name: "无关键词", keywords: [], isDefault: false }] }), /至少要有一个/);
  assert.throws(() => validateAutoApplySettings({ resumes: [{ id: "x", name: "甲", keywords: [], isDefault: true }, { id: "y", name: "乙", keywords: [], isDefault: true }] }), /默认简历/);
  assert.throws(() => validateAutoApplySettings({ resumes: [{ id: "x", name: "同名.pdf", keywords: ["a"] }, { id: "y", name: "同名", keywords: ["b"] }] }), /不能重复/);
  assert.throws(() => validateAutoApplySettings({ resumes: Array.from({ length: 11 }, (_, i) => ({ id: `${i}`, name: `简历${i}`, keywords: ["a"] })) }), /最多 10 份/);
  const upserted = upsertResume(withDefault, { id: "a", name: " 张三-Android ", keywords: ["Android", " ", "Android"], isDefault: true });
  assert.deepEqual(upserted[0], { id: "a", name: "张三-Android", keywords: ["Android"], isDefault: true });
  assert.deepEqual(upserted.map(item => item.isDefault), [true, false, false]);
  assert.deepEqual(moveResume(rules, "b", true).map(item => item.id), ["b", "a"]);
  assert.equal(moveResume(rules, "a", true), rules);
  assert.equal(sameCompany("示例科技（北京）", "示例 科技"), true);
  assert.equal(sameCompany("华为", "华为云计算"), false);
  assert.equal(sameCompany("", ""), false);
});

test("自动发简历与 Android 同口径：按岗位选简历名称、只处理自动沟通过且有新消息的会话、每个职位只发一次", () => {
  const { pickResume, resumeNameMatches, awaitingResume, simulateResumeRun } = require("./model.js");
  const day = "2026-10-22";
  const rules = [{ id: "a", name: "张三-Android", keywords: ["Android", "Kotlin"], isDefault: false }, { id: "b", name: "张三-后端.pdf", keywords: ["后端"], isDefault: false }];
  assert.equal(pickResume("高级 android 开发", rules), "张三-Android");
  assert.equal(resumeNameMatches("张三-Android.PDF", "张三-Android"), true);
  assert.equal(resumeNameMatches("张三-Android-旧版.pdf", "张三-Android"), false);
  const contacted = { jobKey: "k1", company: "示例科技", position: "Android 开发", salary: "15-25K", day, result: "contacted" };
  const other = { jobKey: "k2", company: "乙公司", position: "运营", salary: "8K", day, result: "contacted" };
  assert.equal(awaitingResume([contacted, { ...contacted, result: "resume-sent" }]).length, 0);
  const settings = { ...defaultAutoApplySettings(), resumes: rules };
  const chats = [{ company: "陌生公司", unread: true }, { company: "乙公司", unread: true }, { company: "示例科技", unread: true }, { company: "丙公司", unread: false }];
  const dry = simulateResumeRun(chats, settings, [contacted, other], day, true);
  assert.equal(dry.records.length, 0);
  assert.deepEqual(dry.preview.map(item => item.resumeName), [null, "张三-Android"]);
  assert.match(dry.stopReason, /未点击任何按钮/);
  const live = simulateResumeRun(chats, settings, [contacted, other], day, false);
  assert.deepEqual(live.records.map(item => [item.jobKey, item.result]), [["k1", "resume-sent"]]);
  assert.equal(simulateResumeRun(chats, settings, [contacted, other, ...live.records], day, false).records.length, 0);
  // 公司严格匹配：「示例」不会配到「示例科技」。
  assert.equal(simulateResumeRun([{ company: "示例", unread: true }], settings, [contacted], day, true).preview.length, 0);
  assert.match(simulateResumeRun(chats, { ...settings, dailyLimit: 1 }, [contacted, { ...live.records[0], jobKey: "old" }], day, false).stopReason, /发简历上限 1 份/);
});

test("日记草稿按最后编辑倒序，区分新日记、修改与原日记已删除", () => {
  const entries = [{ id: "a", deletedAt: null }, { id: "b", deletedAt: "2026-09-28T00:00:00.000Z" }];
  const drafts = [
    { key: "new-1", entryId: null, updatedAt: "2026-09-28T01:00:00.000Z" },
    { key: "edit:a", entryId: "a", updatedAt: "2026-09-28T03:00:00.000Z" },
    { key: "edit:b", entryId: "b", updatedAt: "2026-09-28T02:00:00.000Z" },
    { key: "edit:c", entryId: "c", updatedAt: "2026-09-27T02:00:00.000Z" },
  ];
  const list = listDiaryDrafts(drafts, entries);
  assert.deepEqual(list.map(item => [item.draft.key, item.kind]), [["edit:a", "edit"], ["edit:b", "orphan"], ["new-1", "new"], ["edit:c", "orphan"]]);
  assert.equal(list[0].entry, entries[0]);
  assert.equal(list[1].entry, null);
  assert.deepEqual(listDiaryDrafts(undefined, undefined), []);
});

test("日记日期搜索支持常见写法，年份可省略，非法日期不当作日期", () => {
  const now = new Date(2026, 8, 28, 21, 0);
  const day = (year, month, dayOfMonth) => ({ year, month, day: dayOfMonth });
  const pick = value => value && { year: value.year, month: value.month, day: value.day };
  for (const query of ["2026-09-27", "2026/9/27", "2026.9.27", "2026年9月27日", "20260927", " 2026 年 9 月 27 日 "]) assert.deepEqual(pick(parseDiaryDateQuery(query, now)), day(2026, 9, 27));
  for (const query of ["9-27", "9/27", "9.27", "9月27日", "9月27", "09-27"]) assert.deepEqual(pick(parseDiaryDateQuery(query, now)), day(null, 9, 27));
  assert.deepEqual(pick(parseDiaryDateQuery("2026年9月", now)), day(2026, 9, null));
  assert.deepEqual(pick(parseDiaryDateQuery("9月", now)), day(null, 9, null));
  assert.deepEqual(pick(parseDiaryDateQuery("昨天", now)), day(2026, 9, 27));
  assert.equal(parseDiaryDateQuery("2月29日", now).label, "2月29日");
  assert.equal(parseDiaryDateQuery("2026年9月27日", now).label, "2026年9月27日");
  for (const query of ["2026-02-29", "13月1日", "9月31日", "0-1", "跑步", "", "2026-9-27-1"]) assert.equal(parseDiaryDateQuery(query, now), null);
});

test("日记搜索可按日期找出当天全部记录，同时保留文字匹配", () => {
  const now = new Date(2026, 8, 28, 21, 0);
  const entry = (id, occurredAt, text) => ({ id, title: "", text, photos: [], audios: [], occurredAt: occurredAt.toISOString(), deletedAt: null });
  const entries = [entry("a", new Date(2026, 8, 27, 8), "跑步"), entry("b", new Date(2026, 8, 27, 22), "评审"),
    entry("c", new Date(2025, 8, 27, 9), "去年"), entry("d", new Date(2026, 8, 20, 9), "想起 9.27 那天")];
  const ids = query => selectDiaryEntries(entries, { now, query }).groups.flatMap(group => group.entries.map(item => item.id));
  assert.deepEqual(ids("2026-09-27"), ["b", "a"]);
  assert.deepEqual(ids("9月27日"), ["b", "a", "c"]);
  assert.deepEqual(ids("9.27"), ["b", "a", "d", "c"]);
  assert.deepEqual(ids("昨天"), ["b", "a"]);
  assert.equal(selectDiaryEntries(entries, { now, query: "9月27日" }).dateLabel, "9月27日");
  assert.equal(selectDiaryEntries(entries, { now, query: "跑步" }).dateLabel, null);
});

test("日记保存校验：可纯附件，不存空记录，时间可补写但不能在未来", () => {
  const now = new Date(2026, 8, 28, 21, 0);
  const past = new Date(2026, 0, 1, 8, 0);
  assert.deepEqual(validateDiaryEntry({ title: "  标题 ", text: " 正文\n ", occurredAt: past.toISOString(), extra: 1 }, now),
    { title: "标题", text: "正文", photos: [], audios: [], occurredAt: past.toISOString() });
  assert.equal(validateDiaryEntry({ photos: [{ id: "p", label: "天空" }], occurredAt: past }, now).photos.length, 1);
  assert.equal(validateDiaryEntry({ audios: [{ id: "v", seconds: 3 }], occurredAt: now }, now).audios[0].seconds, 3);
  assert.throws(() => validateDiaryEntry({ title: " ", text: "\n", occurredAt: past }, now), /写点什么/);
  assert.throws(() => validateDiaryEntry({ text: "a", occurredAt: new Date(2026, 8, 28, 21, 1) }, now), /晚于现在/);
  assert.throws(() => validateDiaryEntry({ text: "a", occurredAt: "坏时间" }, now), /有效的记录时间/);
  assert.throws(() => validateDiaryEntry({ title: "字".repeat(51), occurredAt: past }, now), /标题/);
  for (const seconds of [0, 1.5, "3", null]) assert.throws(() => validateDiaryEntry({ audios: [{ id: "v", seconds }], occurredAt: past }, now));
  assert.throws(() => validateDiaryEntry({ photos: [{ label: "无标识" }], occurredAt: past }, now), /标识/);
});

test("日记首页按月展示未删除记录，同日多条按时间倒序，搜索覆盖全部时间且只匹配文字", () => {
  const now = new Date(2026, 8, 28, 21, 0);
  const at = (month, day, hour) => new Date(2026, month, day, hour).toISOString();
  const entry = (id, occurredAt, fields = {}) => ({ id, title: "", text: "", photos: [], audios: [], occurredAt, deletedAt: null, ...fields });
  const entries = [
    entry("a", at(8, 27, 8), { text: "早起跑步" }),
    entry("b", at(8, 27, 22), { title: "评审", text: "顺利" }),
    entry("c", at(8, 28, 9), { audios: [{ id: "v", seconds: 42 }] }),
    entry("d", at(7, 10, 9), { text: "八月的跑步" }),
    entry("e", at(8, 20, 9), { text: "跑步", deletedAt: at(8, 21, 9) }),
    entry("f", "坏时间", { text: "跑步没有时间" }),
  ];
  const result = selectDiaryEntries(entries, { now });
  assert.deepEqual(result.groups.map(group => group.label), ["9月28日 周一 · 今天", "9月27日 周日 · 昨天"]);
  assert.deepEqual(result.groups[1].entries.map(item => item.id), ["b", "a"]);
  assert.equal(result.total, 3);
  assert.deepEqual(result.months, [{ key: "2026-09", count: 3 }, { key: "2026-08", count: 1 }]);
  assert.equal(result.latestMonth, "2026-09");
  const search = selectDiaryEntries(entries, { now, month: "2026-08", query: " 跑步 " });
  assert.deepEqual(search.groups.flatMap(group => group.entries.map(item => item.id)), ["a", "d", "f"]);
  assert.equal(search.groups.at(-1).label, "时间未记录");
  assert.equal(selectDiaryEntries(entries, { now, query: "评审" }).total, 1);
  assert.equal(selectDiaryEntries(entries, { now, month: "2026-07" }).total, 0);
  for (const month of ["2026-10", "2026-13", "2026-9", null]) assert.throws(() => selectDiaryEntries(entries, { now, month }));
});

test("日记回收站保留原日期与附件，恢复不改记录日期，重复移入不改删除时间", () => {
  const now = new Date(2026, 8, 28, 12, 0);
  const original = { id: "x", title: "", text: "晚霞", photos: [{ id: "p", label: "天空" }], audios: [{ id: "v", seconds: 5 }], occurredAt: new Date(2026, 8, 1).toISOString(), deletedAt: null };
  const trashed = moveDiaryToTrash(original, now);
  assert.equal(trashed.deletedAt, now.toISOString());
  assert.equal(moveDiaryToTrash(trashed, new Date(2026, 8, 29)).deletedAt, now.toISOString());
  assert.deepEqual(restoreDiaryEntry(trashed), original);
  assert.equal(original.deletedAt, null);
  const older = { ...trashed, id: "y", deletedAt: new Date(2026, 8, 2).toISOString() };
  assert.deepEqual(trashedDiaryEntries([older, original, trashed]).map(item => item.id), ["x", "y"]);
});

test("日记示例数据含同日多条、纯语音、照片与回收站记录，且不晚于当前时间", () => {
  const now = new Date(2026, 8, 28, 21, 0);
  const entries = initialDiaryEntries(now);
  assert.equal(new Set(entries.map(item => item.id)).size, entries.length);
  assert.ok(entries.every(item => new Date(item.occurredAt) <= now));
  assert.ok(entries.some(item => !item.text && item.audios.length));
  assert.ok(entries.some(item => item.photos.length > 3));
  assert.equal(trashedDiaryEntries(entries).length, 1);
  assert.ok(selectDiaryEntries(entries, { now }).groups.some(group => group.entries.length > 1));
});

test("进度校验清理必填笔记，完成度可选且仅允许 0–100 整数", () => {
  assert.equal(LIMITS.maxProgressNote, 2000);
  const input = Object.freeze({ note: '  <img src=x onerror=alert(1)>\n学习 JWT  ', percent: "0", ignored: true });
  assert.deepEqual(validateProgress(input), { note: '<img src=x onerror=alert(1)>\n学习 JWT', percent: 0 });
  for (const percent of [undefined, null, "", " \t\n"]) assert.deepEqual(validateProgress({ note: "计划", percent }), { note: "计划", percent: null });
  for (const percent of [0, 100, "100", " 25 "]) assert.equal(validateProgress({ note: "计划", percent }).percent, Number(percent));
  assert.equal(validateProgress({ note: "字".repeat(2000) }).note.length, 2000);
  for (const note of [undefined, null, "", " \n ", "字".repeat(2001)]) assert.throws(() => validateProgress({ note, percent: 20 }));
  for (const percent of [-1, 101, 0.5, "0.5", "bad", NaN, Infinity, true, false, [], {}, [1]]) assert.throws(() => validateProgress({ note: "计划", percent }));
});

test("项目示例进度关联最新完成示例，生成结果确定且互相独立", () => {
  const records = initialFocusRecords(new Date(2024, 5, 15));
  const entries = initialProgressEntries(records);
  assert.equal(entries.length, 3);
  assert.deepEqual(entries, initialProgressEntries(records));
  assert.deepEqual(entries, initialProgressEntries([...records].reverse()));
  assert.equal(new Set(entries.map(entry => entry.id)).size, 3);
  for (const entry of entries) {
    const record = records.filter(record => record.focusItemId === entry.focusItemId).sort((a, b) => Date.parse(b.endedAt) - Date.parse(a.endedAt))[0];
    assert.deepEqual(Object.keys(entry).sort(), ["id", "recordId", "focusItemId", "recordEndedAt", "note", "percent", "updatedAt"].sort());
    assert.equal(entry.recordId, record.id);
    assert.equal(entry.recordEndedAt, record.endedAt);
    assert.equal(entry.updatedAt, record.endedAt);
    assert.deepEqual(validateProgress(entry), { note: entry.note, percent: entry.percent });
    assert.equal(latestProjectProgress(entries, entry.focusItemId), entry);
  }
  const snapshot = JSON.stringify(records);
  entries[0].note = "修改";
  assert.notEqual(initialProgressEntries(records)[0].note, "修改");
  assert.equal(JSON.stringify(records), snapshot);
  assert.deepEqual(initialProgressEntries([]), []);
  const session = { ...records[0], id: "real", source: "session", endedAt: new Date(2025, 0, 1).toISOString() };
  assert.deepEqual(initialProgressEntries([...records, session]), initialProgressEntries(records));
});

test("项目最新进度优先完成日期，旧记录补填不会覆盖新记录，同次修改按更新时间及插入顺序", () => {
  const make = (id, recordEndedAt, updatedAt, focusItemId = "project") => Object.freeze({ id, recordId: id, focusItemId, recordEndedAt, updatedAt, note: id, percent: null });
  const current = make("current", "2024-06-02T10:00:00Z", "2024-06-02T11:00:00Z");
  const backfill = make("backfill", "2024-06-01T10:00:00Z", "2024-06-10T11:00:00Z");
  const revision = Object.freeze({ ...make("revision", current.recordEndedAt, "2024-06-03T11:00:00Z"), recordId: current.recordId });
  const tied = Object.freeze({ ...make("tied", revision.recordEndedAt, revision.updatedAt), recordId: current.recordId });
  const other = make("other", "2025-01-01T00:00:00Z", "2025-01-01T00:00:00Z", "other");
  const entries = Object.freeze([revision, current, backfill, other, tied]);
  const snapshot = JSON.stringify(entries);
  assert.equal(latestProjectProgress([], "project"), null);
  assert.equal(latestProjectProgress(entries, "missing"), null);
  assert.equal(latestProjectProgress([current, backfill], "project"), current);
  assert.equal(latestProjectProgress([revision, current], "project"), revision);
  assert.equal(latestProjectProgress(entries, "project"), tied);
  assert.equal(JSON.stringify(entries), snapshot);
});

test("累计统计覆盖所有历史，自然日含空闲直至今天，活跃日均与周期 API 兼容", () => {
  const now = new Date(2024, 1, 5, 9);
  const records = Object.freeze([
    focusRecord("old", new Date(2023, 11, 31, 23), 30),
    focusRecord("a", new Date(2024, 1, 1, 9), 25),
    focusRecord("b", new Date(2024, 1, 1, 12), 35, { source: "sample" }),
    focusRecord("c", new Date(2024, 1, 3, 12), 30),
  ].map(Object.freeze));
  const snapshot = JSON.stringify(records);
  assert.deepEqual(allTimeFocusSummary(records, now), {
    minutes: 120, count: 4, activeDays: 3, calendarDays: 37,
    calendarAverageMinutes: 3.243243243, activeAverageMinutes: 40, firstDate: "2023-12-31", lastDate: "2024-02-03",
  });
  const filtered = records.filter(record => record.source !== "sample");
  assert.equal(allTimeFocusSummary(filtered, now).minutes, 85);
  assert.equal(allTimeFocusSummary(filtered, now).count, 3);
  assert.equal(focusSummary(records).averageMinutes, 40);
  assert.equal(JSON.stringify(records), snapshot);
  assert.equal(now.getTime(), new Date(2024, 1, 5, 9).getTime());
});

test("累计统计空数据为零，按本地完成日排除未来日期但允许今天稍后示例", () => {
  const now = new Date(2024, 1, 29, 0, 1);
  const empty = { minutes: 0, count: 0, activeDays: 0, calendarDays: 0, calendarAverageMinutes: 0, activeAverageMinutes: 0, firstDate: null, lastDate: null };
  assert.deepEqual(allTimeFocusSummary([], now), empty);
  assert.deepEqual(allTimeFocusSummary([]), empty);
  const future = focusRecord("future", new Date(2024, 2, 1), 100);
  assert.deepEqual(allTimeFocusSummary([future], now), empty);
  const record = focusRecord("today", new Date(2024, 1, 29, 23), 999, { durationSeconds: 61, source: "sample" });
  const summary = allTimeFocusSummary([future, record], now);
  assert.equal(summary.count, 1);
  assert.equal(summary.calendarDays, 1);
  assert.equal(summary.activeDays, 1);
  assert.equal(summary.firstDate, "2024-02-29");
  assert.equal(summary.lastDate, "2024-02-29");
  closeMinutes(summary.minutes, 61 / 60);
  closeMinutes(summary.calendarAverageMinutes, 61 / 60);
  closeMinutes(summary.activeAverageMinutes, 61 / 60);
  assert.throws(() => allTimeFocusSummary([], new Date(NaN)));
});

test("累计自然日使用日历序数，跨时区及夏令时开始结束不会偏差", () => {
  const script = `
    const assert = require("node:assert/strict");
    const { allTimeFocusSummary } = require("./model.js");
    for (const [month, day] of [[2, 10], [10, 3]]) {
      const start = new Date(2024, month, day - 1, 23);
      const now = new Date(2024, month, day + 1, 0);
      const summary = allTimeFocusSummary([{ endedAt: start.toISOString(), durationMinutes: 30 }], now);
      assert.equal(summary.calendarDays, 3);
      assert.equal(summary.calendarAverageMinutes, 10);
      assert.equal(summary.activeAverageMinutes, 30);
    }
    const instant = new Date("2024-01-01T01:00:00Z");
    const summary = allTimeFocusSummary([{ endedAt: instant.toISOString(), durationMinutes: 25 }], instant);
    assert.equal(summary.firstDate, process.env.EXPECTED_DAY);
    assert.equal(summary.lastDate, process.env.EXPECTED_DAY);
    assert.equal(summary.calendarDays, 1);
  `;
  for (const [TZ, EXPECTED_DAY] of [["America/New_York", "2023-12-31"], ["Asia/Shanghai", "2024-01-01"]]) {
    execFileSync(process.execPath, ["-e", script], { cwd: __dirname, env: { ...process.env, TZ, EXPECTED_DAY } });
  }
});

test("CSV 十三列附加当前进度快照，保留零完成度和更新时间并转义多行公式", () => {
  const record = focusRecord("progress-csv", new Date(2024, 1, 29, 12), 25, {
    focusItemTitle: "历史项目名称", progress: Object.freeze({ note: '=学习,"JWT"\r\n下一步', percent: 0, updatedAt: "2024-03-01T10:00:00Z" }),
  });
  Object.freeze(record);
  const snapshot = JSON.stringify(record);
  const csv = exportFocusCsv([record]);
  assert.equal(csv.split("\r\n")[0].split(",").length, 13);
  assert.ok(csv.endsWith(`,"历史项目名称","25","1500","'=学习,""JWT""\r\n下一步","0","2024-03-01T10:00:00Z"\r\n`));
  for (const note of ["+1", "-1", "@SUM(A1)", " \t=1", "\r\n+1", "<script>alert(1)</script>"]) {
    const escaped = /^[\s]*[=+\-@]/.test(note) ? `'${note}` : note;
    assert.ok(exportFocusCsv([{ ...record, progress: { note, percent: null } }]).endsWith(`,"${escaped}","",""\r\n`));
  }
  assert.equal(JSON.stringify(record), snapshot);
});

function fixture() {
  let now = 0;
  return { timer: new Timer(() => now), advance: milliseconds => { now += milliseconds; } };
}

test("默认计时为 25 分钟且不自动开始", () => {
  const { timer } = fixture();
  assert.equal(timer.remainingSeconds, MODES.focus * LIMITS.secondsPerMinute);
  assert.equal(timer.running, false);
  assert.equal(timer.completed, false);
});

test("系统墙钟跳变不会影响默认计时源", context => {
  let wallNow = 0;
  context.mock.method(Date, "now", () => wallNow);
  const timer = new Timer();
  timer.start();
  wallNow = 86400000;
  assert.equal(timer.remainingSeconds, MODES.focus * LIMITS.secondsPerMinute);
  assert.equal(timer.tick(), null);
});

test("暂停后保留毫秒精度，恢复后不计算暂停时间", () => {
  const { timer, advance } = fixture();
  timer.start();
  advance(1500);
  timer.pause();
  assert.equal(timer.remainingMs, 1498500);
  advance(60000);
  assert.equal(timer.remainingSeconds, 1499);
  timer.start();
  advance(500);
  assert.equal(timer.remainingSeconds, 1498);
});

test("重复开始不会改变计时结束时间", () => {
  const { timer, advance } = fixture();
  timer.start();
  advance(10000);
  assert.equal(timer.start(), false);
  assert.equal(timer.remainingSeconds, 1490);
});

test("后台延迟唤醒后按结束时间结算且只记账一次", () => {
  const { timer, advance } = fixture();
  timer.start();
  advance(timer.totalMs + 900000);
  assert.equal(timer.remainingSeconds, 0);
  assert.deepEqual(timer.tick(), { mode: "focus", minutes: 25 });
  assert.equal(timer.completed, true);
  assert.equal(timer.running, false);
  assert.equal(timer.tick(), null);
  assert.equal(timer.start(), false);
  timer.reset();
  assert.equal(timer.start(), true);
});

test("休息返回独立模式，便于 UI 排除专注记账", () => {
  const { timer, advance } = fixture();
  timer.selectMode("short");
  timer.start();
  advance(timer.totalMs);
  assert.deepEqual(timer.tick(), { mode: "short", minutes: 5 });
});

test("切换模式重置状态，但重复选择同一模式保留进度", () => {
  const { timer, advance } = fixture();
  timer.start();
  advance(10000);
  timer.selectMode("focus");
  assert.equal(timer.remainingSeconds, 1490);
  timer.selectMode("long");
  assert.equal(timer.remainingSeconds, 900);
  assert.equal(timer.running, false);
  assert.equal(timer.deadline, null);
  assert.throws(() => timer.selectMode("invalid"));
});

test("更新时长原子校验且只允许整数范围", () => {
  const { timer } = fixture();
  for (const invalid of [0, -1, 121, 1.5, "", "abc", Infinity]) {
    assert.throws(() => timer.setDurations({ focus: invalid, short: 5, long: 15 }));
    assert.deepEqual(timer.durations, MODES);
  }
  timer.setDurations({ focus: "1", short: "2", long: "3" });
  assert.equal(timer.remainingSeconds, 60);
  assert.deepEqual(timer.durations, { focus: 1, short: 2, long: 3 });
});

test("计时格式向上取整，不显示负值，支持超过一小时", () => {
  assert.equal(formatTime(61), "01:01");
  assert.equal(formatTime(0.5), "00:01");
  assert.equal(formatTime(-10), "00:00");
  assert.equal(formatTime(7200), "120:00");
});

test("待办输入清理和边界校验", () => {
  const valid = { title: "  阅读  ", category: "个人成长", important: false };
  assert.deepEqual(validateTask(valid), { title: "阅读", category: "个人成长", important: false, steps: [] });
  for (const title of ["", "   ", "a".repeat(LIMITS.maxTaskTitle + 1)]) assert.throws(() => validateTask({ ...valid, title }));
  assert.throws(() => validateTask({ ...valid, category: "未知分类" }));
});

test("小步校验：可以没有，有则要有名字且不超上限", () => {
  assert.deepEqual(validateSteps(undefined), []);
  assert.deepEqual(validateSteps([{ id: "a", title: "  写提纲  ", done: true }]), [{ id: "a", title: "写提纲", done: true }]);
  assert.throws(() => validateSteps([{ id: "a", title: "   " }]));
  assert.throws(() => validateSteps([{ id: "a", title: "x".repeat(LIMITS.maxTaskStepTitle + 1) }]));
  assert.throws(() => validateSteps(Array.from({ length: LIMITS.maxTaskSteps + 1 }, (_, i) => ({ id: `s${i}`, title: "步" }))));
});

test("小步编辑：空白占位不算修改，末行为空时不重复追加", () => {
  const blank = { id: "blank", title: "  ", done: false };
  const first = { id: "first", title: " 写提纲 ", done: false };
  assert.deepEqual(filledTaskSteps([blank, first]), [first]);
  assert.equal(canAddTaskStep([]), true);
  assert.equal(canAddTaskStep([blank]), false);
  assert.equal(canAddTaskStep([first]), true);
  assert.equal(canAddTaskStep(Array.from({ length: LIMITS.maxTaskSteps }, (_, i) => ({ id: `s${i}`, title: "步" }))), false);
  const original = { title: " 事项 ", category: "工作", important: false, steps: [first] };
  assert.equal(sameTaskDraftContent(original, { ...original, title: "事项", steps: [{ ...first, title: "写提纲", done: true }, blank] }), true);
  assert.equal(sameTaskDraftContent(original, { ...original, steps: [{ ...first, title: "改名" }] }), false);
  assert.equal(sameTaskDraftContent(original, { ...original, steps: [{ ...first, id: "other" }] }), false);
  assert.equal(sameTaskDraftContent(original, { ...original, important: true }), false);
});

test("L：躺得越久阶段越靠后，完成的事不发酵", () => {
  const today = "2026-03-20";
  assert.equal(taskAge({ createdAt: today, done: false }, today).stage, "fresh");
  assert.equal(taskAge({ createdAt: "2026-03-19", done: false }, today).stage, "fresh");
  assert.equal(taskAge({ createdAt: "2026-03-17", done: false }, today).stage, "resting");
  assert.equal(taskAge({ createdAt: "2026-03-10", done: false }, today).stage, "stale");
  assert.equal(taskAge({ createdAt: "2026-03-10", done: true }, today).stage, "done");
  // 未来日期不应产生负数天。
  assert.equal(taskAge({ createdAt: "2026-04-01", done: false }, today).days, 0);
});

test("L：天数按日历差计算，跨月与跨夏令时不出偏差", () => {
  assert.equal(daysBetween("2026-02-26", "2026-03-02"), 4);
  assert.equal(daysBetween("2026-03-07", "2026-03-09"), 2);
  assert.equal(daysBetween("bad", "2026-03-09"), 0);
});

test("M：走过的小步即进度，没有小步只有两种状态", () => {
  const task = { done: false, steps: [{ id: "a", title: "一", done: true }, { id: "b", title: "二", done: false }] };
  assert.deepEqual(taskProgress(task), { total: 2, walked: 1, percent: 50 });
  assert.equal(nextStep(task).id, "b");
  assert.deepEqual(taskProgress({ done: false, steps: [] }), { total: 0, walked: 0, percent: 0 });
  assert.deepEqual(taskProgress({ done: true, steps: [] }), { total: 0, walked: 0, percent: 100 });
  assert.equal(nextStep({ steps: [] }), null);
});

test("完成父项会走完所有小步，保留其他字段且不修改输入", () => {
  const now = new Date(2026, 2, 20, 12);
  const task = Object.freeze({ id: "task", title: "事项", done: false, important: true,
    steps: Object.freeze([Object.freeze({ id: "a", done: true }), Object.freeze({ id: "b", done: false })]) });
  const completed = completeTask(task, now);
  assert.notEqual(completed, task);
  assert.notEqual(completed.steps, task.steps);
  assert.deepEqual(completed, { ...task, done: true, completedAt: now.toISOString(), steps: [{ id: "a", done: true }, { id: "b", done: true }] });
  assert.equal(task.steps[1].done, false);
  assert.equal(now.getTime(), new Date(2026, 2, 20, 12).getTime());
  assert.deepEqual(completeTask({ id: "plain" }, now), { id: "plain", done: true, completedAt: now.toISOString(), steps: [] });
  assert.throws(() => completeTask(task, new Date(NaN)));
});

test("重复完成保留原始完成时间，旧未知时间不补写历史", () => {
  const later = new Date(2026, 2, 21);
  for (const completedAt of [undefined, null, "bad", "2026-03-19T12:00:00.000Z"]) {
    const task = Object.freeze({ done: true, completedAt, steps: Object.freeze([]) });
    const result = completeTask(task, later);
    assert.notEqual(result, task);
    assert.equal(result.completedAt, completedAt);
    assert.equal(result.done, true);
  }
  assert.equal(completeTask({ done: true }).completedAt, undefined);
});

test("小步更新自动完成父项或清空完成时间，已完成父项必须显式重开", () => {
  const now = new Date(2026, 2, 20, 12);
  const task = Object.freeze({ id: "task", done: false, completedAt: "stale",
    steps: Object.freeze([Object.freeze({ id: "a", done: true }), Object.freeze({ id: "b", done: false })]) });
  const partial = setTaskStep(task, "a", false, now);
  assert.deepEqual(partial.steps.map(step => step.done), [false, false]);
  assert.equal(partial.done, false);
  assert.equal(partial.completedAt, null);
  const completed = setTaskStep(task, "b", true, now);
  assert.equal(completed.done, true);
  assert.equal(completed.completedAt, now.toISOString());
  assert.deepEqual(task.steps.map(step => step.done), [true, false]);
  assert.throws(() => setTaskStep(completed, "a", false, now), /重新打开/);
  assert.throws(() => setTaskStep(completed, "a", true, now), /重新打开/);
  assert.throws(() => setTaskStep(task, "missing", true, now), /小步/);
  assert.throws(() => setTaskStep({ done: false }, "missing", true, now), /小步/);
  assert.throws(() => setTaskStep(task, "b", true, new Date(NaN)));
});

test("重开有小步的完成项必须选有效重做步骤，其余进度与输入保持不变", () => {
  const task = Object.freeze({ id: "task", done: true, completedAt: "2026-03-19T12:00:00.000Z",
    steps: Object.freeze([Object.freeze({ id: "a", done: true }), Object.freeze({ id: "b", done: true })]) });
  assert.throws(() => reopenTask(task), /小步/);
  assert.throws(() => reopenTask(task, ["missing"]), /小步/);
  const reopened = reopenTask(task, ["missing", "b", "b"]);
  assert.deepEqual(reopened, { ...task, done: false, completedAt: null, steps: [{ id: "a", done: true }, { id: "b", done: false }] });
  assert.notEqual(reopened, task);
  assert.notEqual(reopened.steps[0], task.steps[0]);
  assert.deepEqual(task.steps.map(step => step.done), [true, true]);
  assert.equal(task.done, true);
  assert.deepEqual(reopenTask({ id: "plain", done: true }), { id: "plain", done: false, completedAt: null, steps: [] });
  assert.deepEqual(reopenTask(reopened), reopened);
  assert.throws(() => reopenTask({ done: true, steps: [{ id: "only", done: true }] }), /小步/);
  const recompleted = setTaskStep(reopened, "b", true, new Date(2026, 2, 22));
  assert.equal(recompleted.completedAt, new Date(2026, 2, 22).toISOString());
});

test("完成分组按本地今天昨天及月份倒序，未知时间置后且过滤待办与放下项", () => {
  const today = new Date(2026, 2, 20, 12);
  const make = (id, date, extra = {}) => Object.freeze({ id, done: true, completedAt: date.toISOString(), ...extra });
  const tasks = Object.freeze([
    make("old", new Date(2025, 11, 31, 23)),
    Object.freeze({ id: "unknown", done: true }),
    make("early", new Date(2026, 2, 20, 1)),
    make("month", new Date(2026, 2, 18, 12)),
    make("yesterday", new Date(2026, 2, 19, 23)),
    make("latest", today),
    make("tie", today),
    make("pending", today, { done: false }),
    make("archived", today, { archived: true }),
    make("older-month", new Date(2026, 1, 28, 12)),
    make("earlier-month", new Date(2026, 2, 1, 12)),
  ]);
  const snapshot = JSON.stringify(tasks);
  const groups = groupCompletedTasks(tasks, today);
  assert.deepEqual(groups.map(({ key, label }) => ({ key, label })), [
    { key: "today", label: "今天" }, { key: "yesterday", label: "昨天" },
    { key: "2026-03", label: "2026年3月" }, { key: "2026-02", label: "2026年2月" },
    { key: "2025-12", label: "2025年12月" }, { key: "unknown", label: "完成时间未记录" },
  ]);
  assert.deepEqual(groups.map(group => group.tasks.map(task => task.id)), [["latest", "tie", "early"], ["yesterday"], ["month", "earlier-month"], ["older-month"], ["old"], ["unknown"]]);
  assert.equal(JSON.stringify(tasks), snapshot);
  assert.equal(today.getTime(), new Date(2026, 2, 20, 12).getTime());
  assert.deepEqual(groupCompletedTasks([], today), []);
  assert.deepEqual(groupCompletedTasks(null), []);
  assert.throws(() => groupCompletedTasks([], new Date(NaN)));
});

test("无效与未来完成时间全部归未知，不将缺失日期当作纪元或修正非法日历日期", () => {
  const today = new Date(2026, 2, 20, 12);
  const values = [undefined, null, "", "bad", 0, false, "2026-02-30T12:00:00Z", "2026-13-01T12:00:00Z", new Date(today.getTime() + 1).toISOString(), new Date(2026, 2, 21).toISOString()];
  const tasks = Object.freeze(values.map((completedAt, id) => Object.freeze({ id, done: true, completedAt })));
  assert.deepEqual(groupCompletedTasks(tasks, today), [{ key: "unknown", label: "完成时间未记录", tasks }]);
});

test("完成日期分组跨本地午夜、月份、年份和夏令时", () => {
  const script = `
    const assert = require("node:assert/strict");
    const { groupCompletedTasks } = require("./model.js");
    for (const [year, month, day] of [[2024, 2, 11], [2024, 10, 4], [2025, 0, 1], [2024, 2, 1]]) {
      const now = new Date(year, month, day, 0, 1);
      const yesterday = new Date(year, month, day - 1, 0, 1);
      const groups = groupCompletedTasks([{ done: true, completedAt: yesterday.toISOString() }, { done: true, completedAt: now.toISOString() }], now);
      assert.deepEqual(groups.map(group => group.key), ["today", "yesterday"]);
    }
    const now = new Date("2024-03-01T02:00:00Z");
    const groups = groupCompletedTasks([{ done: true, completedAt: "2024-02-29T20:00:00Z" }], now);
    assert.equal(groups[0].key, process.env.EXPECTED_GROUP);
  `;
  for (const [TZ, EXPECTED_GROUP] of [["America/New_York", "today"], ["Asia/Shanghai", "today"], ["UTC", "yesterday"]]) {
    execFileSync(process.execPath, ["-e", script], { cwd: __dirname, env: { ...process.env, TZ, EXPECTED_GROUP } });
  }
});

test("completedTaskDate 只校验严格完成时间，不限制完成或归档状态", () => {
  const now = new Date(2026, 2, 20, 12);
  const task = Object.freeze({ done: false, archived: true, completedAt: now.toISOString() });
  const date = completedTaskDate(task, now);
  assert.ok(date instanceof Date);
  assert.equal(date.getTime(), now.getTime());
  assert.notEqual(date, now);
  date.setFullYear(2000);
  assert.equal(completedTaskDate(task, now).getTime(), now.getTime());
  assert.equal(completedTaskDate({ completedAt: "2024-02-29T12:30:00+08:00" }, now).toISOString(), "2024-02-29T04:30:00.000Z");
  assert.ok(completedTaskDate({ completedAt: "2000-01-01T00:00:00Z" }) instanceof Date);
  for (const completedAt of [undefined, null, "", "bad", 0, false, now, "2026-02-30T12:00:00Z", "2025-02-29T12:00:00Z", "2026-13-01T12:00:00Z", "2026-03-20", "2026-03-20T12:00:00", "2026-03-20T24:00:00Z", "2026-03-20T12:00:00+25:00", new Date(now.getTime() + 1).toISOString()]) {
    assert.equal(completedTaskDate({ completedAt }, now), null);
  }
  assert.equal(completedTaskDate(null, now), null);
  assert.equal(completedTaskDate(undefined, now), null);
  assert.throws(() => completedTaskDate(task, new Date(NaN)), /日期/);
});

test("selectCompletedTasks 默认当月按日分隔，历史元数据独立且输入不变", () => {
  const now = new Date(2026, 2, 20, 12);
  const make = (id, date, extra = {}) => Object.freeze({ id, done: true, completedAt: date.toISOString(), ...extra });
  const tasks = Object.freeze([
    make("old", new Date(2025, 11, 31, 23)),
    Object.freeze({ id: "unknown", done: true }),
    make("early", new Date(2026, 2, 20, 1)),
    make("month", new Date(2026, 2, 18, 12)),
    make("yesterday", new Date(2026, 2, 19, 23)),
    make("latest", now),
    make("tie", now),
    make("pending", now, { done: false }),
    make("archived", now, { archived: true }),
    make("older-month", new Date(2026, 1, 28, 12)),
    make("earlier-month", new Date(2026, 2, 1, 12)),
    null,
  ]);
  const snapshot = JSON.stringify(tasks);
  const result = selectCompletedTasks(tasks, { now });
  assert.deepEqual(result.groups.map(({ key, label }) => ({ key, label })), [
    { key: "2026-03-20", label: "今天" }, { key: "2026-03-19", label: "昨天" },
    { key: "2026-03-18", label: "3月18日" }, { key: "2026-03-01", label: "3月1日" },
  ]);
  assert.deepEqual(result.groups.map(group => group.tasks.map(task => task.id)), [["latest", "tie", "early"], ["yesterday"], ["month"], ["earlier-month"]]);
  assert.equal(result.total, 6);
  assert.equal(result.shown, 6);
  assert.deepEqual(result.months, [{ key: "2026-03", count: 6 }, { key: "2026-02", count: 1 }, { key: "2025-12", count: 1 }]);
  assert.equal(result.undatedCount, 1);
  assert.equal(result.latestMonth, "2026-03");
  assert.equal(result.groups[0].tasks[0], tasks[5]);
  const options = Object.freeze({ month: "2025-12", now });
  assert.deepEqual(selectCompletedTasks(tasks, options).groups.map(group => group.tasks.map(task => task.id)), [["old"]]);
  assert.equal(JSON.stringify(tasks), snapshot);
  assert.equal(now.getTime(), new Date(2026, 2, 20, 12).getTime());
});

test("selectCompletedTasks 跨多天整体加载20和40条，同日跨页合并且不遗漏", () => {
  const now = new Date(2026, 2, 31, 12);
  const tasks = Object.freeze(Array.from({ length: 55 }, (_, id) => Object.freeze({
    id, done: true, title: "匹配", completedAt: new Date(2026, 2, 30 - Math.floor(id / 15), 12, 59 - id % 15).toISOString(),
  })).reverse());
  for (const query of ["", " 匹配 "]) {
    const first = selectCompletedTasks(tasks, { now, query });
    const second = selectCompletedTasks(tasks, { now, query, limit: 40 });
    const all = selectCompletedTasks(tasks, { now, query, limit: 100000 });
    assert.equal(first.total, 55);
    assert.equal(first.shown, 20);
    assert.deepEqual(first.groups.map(group => group.tasks.length), [15, 5]);
    assert.equal(second.total, 55);
    assert.equal(second.shown, 40);
    assert.deepEqual(second.groups.map(group => group.tasks.length), [15, 15, 10]);
    assert.equal(new Set(second.groups.map(group => group.key)).size, second.groups.length);
    assert.deepEqual(first.groups.flatMap(group => group.tasks.map(task => task.id)), Array.from({ length: 20 }, (_, id) => id));
    assert.deepEqual(second.groups.flatMap(group => group.tasks.map(task => task.id)), Array.from({ length: 40 }, (_, id) => id));
    assert.deepEqual(all.groups.flatMap(group => group.tasks.map(task => task.id)), Array.from({ length: 55 }, (_, id) => id));
    assert.deepEqual(first.months, [{ key: "2026-03", count: 55 }]);
    assert.deepEqual(second.months, first.months);
  }
});

test("selectCompletedTasks 全历史搜索标题分类小步，忽略月份和未知入口且过滤后分页", () => {
  const now = new Date(2026, 2, 20, 12);
  const tasks = [
    { id: "title", done: true, title: "Needle", completedAt: new Date(2026, 2, 18, 12).toISOString() },
    { id: "category", done: true, category: "NEEDLE", completedAt: new Date(2025, 11, 31, 12).toISOString() },
    { id: "step", done: true, steps: [{ title: "a needle step" }], completedAt: new Date(2024, 11, 31, 12).toISOString() },
    { id: "unknown", done: true, title: "needle" },
    { id: "other", done: true, title: "different", completedAt: now.toISOString() },
    { id: "pending", done: false, title: "needle", completedAt: now.toISOString() },
    { id: "archived", done: true, archived: true, title: "needle", completedAt: now.toISOString() },
  ];
  const result = selectCompletedTasks(tasks, { now, query: "  nEeDlE  ", month: "2020-01", undated: true, limit: 3 });
  assert.equal(result.total, 4);
  assert.equal(result.shown, 3);
  assert.deepEqual(result.groups.map(group => group.label), ["2026年3月18日", "2025年12月31日", "2024年12月31日"]);
  assert.deepEqual(result.groups.flatMap(group => group.tasks.map(task => task.id)), ["title", "category", "step"]);
  const all = selectCompletedTasks(tasks, { now, query: "needle", limit: 40 });
  assert.equal(all.groups.at(-1).key, "unknown");
  assert.equal(all.groups.at(-1).tasks[0].id, "unknown");
  const blank = selectCompletedTasks(tasks, { now, query: " \t ", month: "2025-12" });
  assert.deepEqual(blank.groups.flatMap(group => group.tasks.map(task => task.id)), ["category"]);
  for (const options of [{ month: "2020-01" }, { undated: true }, { query: "missing", limit: 1 }]) {
    const selection = selectCompletedTasks(tasks, { now, ...options });
    assert.deepEqual(selection.months, [{ key: "2026-03", count: 2 }, { key: "2025-12", count: 1 }, { key: "2024-12", count: 1 }]);
    assert.equal(selection.undatedCount, 1);
    assert.equal(selection.latestMonth, "2026-03");
  }
});

test("selectCompletedTasks 未知入口包含缺失非法未来时间，搜索未知顺序稳定", () => {
  const now = new Date(2026, 2, 20, 12);
  const values = [undefined, null, "", "bad", 0, false, "2026-02-30T12:00:00Z", new Date(now.getTime() + 1).toISOString()];
  const unknown = values.map((completedAt, id) => ({ id, done: true, title: "match", completedAt }));
  const dated = { id: "dated", done: true, title: "match", completedAt: now.toISOString() };
  const tasks = [...unknown, dated];
  const result = selectCompletedTasks(tasks, { now, undated: true });
  assert.deepEqual(result.groups, [{ key: "unknown", label: "完成时间未记录", tasks: unknown }]);
  assert.equal(result.total, unknown.length);
  assert.equal(result.undatedCount, unknown.length);
  const search = selectCompletedTasks(tasks, { now, query: "match" });
  assert.deepEqual(search.groups.flatMap(group => group.tasks), [dated, ...unknown]);
  assert.deepEqual(selectCompletedTasks(tasks, { now }).groups.flatMap(group => group.tasks), [dated]);
});

test("selectCompletedTasks 空月份不回退，最近月份只取有日期历史且允许1900年前", () => {
  const now = new Date(2026, 2, 20, 12);
  const task = { done: true, completedAt: new Date(2025, 11, 1, 12).toISOString() };
  const empty = selectCompletedTasks([task], { now, month: "2026-02" });
  assert.deepEqual(empty, { groups: [], total: 0, shown: 0, months: [{ key: "2025-12", count: 1 }], undatedCount: 0, latestMonth: "2025-12" });
  assert.equal(selectCompletedTasks([task], { now }).total, 0);
  assert.deepEqual(selectCompletedTasks(null, { now }), { groups: [], total: 0, shown: 0, months: [], undatedCount: 0, latestMonth: null });
  assert.equal(selectCompletedTasks([{ done: true }], { now }).latestMonth, null);
  const historic = { done: true, completedAt: new Date(1899, 11, 1, 12).toISOString() };
  assert.equal(selectCompletedTasks([historic], { now, month: "1899-12" }).total, 1);
  assert.equal(selectCompletedTasks([], { now, month: "0001-01" }).total, 0);
  assert.equal(selectCompletedTasks([]).shown, 0);
});

test("selectCompletedTasks 拒绝非法或未来月份及非正整数limit", () => {
  const now = new Date(2026, 2, 20, 12);
  for (const month of ["", null, 202603, "2026-3", "2026-00", "2026-13", "2026-03-01", " 2026-03", "2026-04", "2027-01", "99999-01"]) {
    assert.throws(() => selectCompletedTasks([], { now, month }), /月份/);
  }
  for (const limit of [0, -1, 1.5, Infinity, NaN, "20", null]) {
    assert.throws(() => selectCompletedTasks([], { now, limit }), /正整数/);
  }
  assert.throws(() => selectCompletedTasks([], { now: new Date(NaN) }), /日期/);
});

test("selectCompletedTasks 跨本地月界年界和夏令时均按日历日期", () => {
  const script = `
    const assert = require("node:assert/strict");
    const { selectCompletedTasks, localDateKey } = require("./model.js");
    for (const [year, month, day] of [[2024, 2, 11], [2024, 10, 4], [2025, 0, 1], [2024, 2, 1]]) {
      const now = new Date(year, month, day, 0, 1);
      const yesterday = new Date(year, month, day - 1, 0, 1);
      const tasks = [yesterday, now].map((date, id) => ({ id, done: true, title: "match", completedAt: date.toISOString() }));
      const search = selectCompletedTasks(tasks, { now, query: "match" });
      assert.deepEqual(search.groups.map(group => group.key), [localDateKey(now), localDateKey(yesterday)]);
      assert.deepEqual(search.groups.map(group => group.label), ["今天", "昨天"]);
      const current = selectCompletedTasks(tasks, { now });
      assert.equal(current.total, now.getMonth() === yesterday.getMonth() ? 2 : 1);
      const previous = selectCompletedTasks(tasks, { now, month: localDateKey(yesterday).slice(0, 7) });
      assert.equal(previous.total, now.getMonth() === yesterday.getMonth() ? 2 : 1);
    }
    const now = new Date("2024-03-01T02:00:00Z");
    const tasks = [{ done: true, completedAt: "2024-02-29T20:00:00Z" }];
    const result = selectCompletedTasks(tasks, { now, query: "", month: process.env.EXPECTED_MONTH });
    assert.equal(result.total, 1);
    assert.equal(result.groups[0].key, process.env.EXPECTED_DAY);
    assert.equal(result.latestMonth, process.env.EXPECTED_MONTH);
    if (process.env.TZ === "America/New_York") {
      const overlap = ["2024-11-03T01:30:00-04:00", "2024-11-03T01:30:00-05:00"].map((completedAt, id) => ({ id, done: true, completedAt }));
      const repeatedHour = selectCompletedTasks(overlap, { now: new Date(2024, 10, 4) });
      assert.equal(repeatedHour.groups.length, 1);
      assert.deepEqual(repeatedHour.groups[0].tasks.map(task => task.id), [1, 0]);
    }
  `;
  for (const [TZ, EXPECTED_MONTH, EXPECTED_DAY] of [["America/New_York", "2024-02", "2024-02-29"], ["Asia/Shanghai", "2024-03", "2024-03-01"], ["UTC", "2024-02", "2024-02-29"]]) {
    execFileSync(process.execPath, ["-e", script], { cwd: __dirname, env: { ...process.env, TZ, EXPECTED_MONTH, EXPECTED_DAY } });
  }
});

test("示例完成时间合理且维持四项，未完成时间显式为空", () => {
  const now = new Date(2026, 0, 1, 0, 1);
  const tasks = initialTasks(now);
  assert.equal(tasks.length, 4);
  for (const task of tasks) {
    if (!task.done) assert.equal(task.completedAt, null);
    else {
      assert.ok(Date.parse(task.completedAt) <= now.getTime());
      assert.ok(daysBetween(task.createdAt, localDateKey(new Date(task.completedAt))) >= 0);
    }
  }
  assert.deepEqual(groupCompletedTasks(tasks, now).map(group => group.key), ["yesterday"]);
});

test("待办不再建模预估时长或专注标题关联", () => {
  assert.equal(Object.hasOwn(require("./model.js"), "stepFocusTitle"), false);
  assert.equal(Object.hasOwn(LIMITS, "maxEstimatedSessions"), false);
  const task = validateTask({ title: "梳理想法", category: "工作", estimate: 3 });
  assert.equal(Object.hasOwn(task, "estimate"), false);
  assert.ok(initialTasks().every(item => !Object.hasOwn(item, "estimate")));
});

test("重要的事跨分类置顶，其余按分类分组，完成的事沉底且空组不出现", () => {
  const tasks = [
    { id: "a", title: "工作普通", category: "工作", done: false },
    { id: "b", title: "生活重要", category: "生活", important: true, done: false },
    { id: "c", title: "工作已完成", category: "工作", done: true },
    { id: "d", title: "工作后到", category: "工作", done: false },
    { id: "e", title: "工作重要", category: "工作", important: true, done: false },
  ];
  const groups = groupTasks(tasks);
  assert.deepEqual(groups.map(group => group.key), ["important", "category:工作"]);
  assert.deepEqual(groups.map(group => group.label), ["重要", "工作"]);
  // 重要组跨分类，按原顺序；分类组内已完成沉底，未完成保持先后。
  assert.deepEqual(groups[0].tasks.map(task => task.id), ["b", "e"]);
  assert.deepEqual(groups[1].tasks.map(task => task.id), ["a", "d", "c"]);
  assert.deepEqual(groupTasks([]), []);
  assert.deepEqual(groupTasks(null), []);
});

test("分组遵循分类定义顺序，未知分类归入末组兜底且不修改输入", () => {
  const tasks = CATEGORIES.slice().reverse().map((category, index) => ({ id: `t${index}`, category, done: false }));
  assert.deepEqual(groupTasks(tasks).map(group => group.label), CATEGORIES.slice());
  const broken = [{ id: "x", category: "已删除分类", done: false }];
  const fallback = groupTasks(broken);
  assert.equal(fallback.length, 1);
  assert.equal(fallback[0].label, CATEGORIES[CATEGORIES.length - 1]);
  assert.deepEqual(fallback[0].tasks.map(task => task.id), ["x"]);
  const original = initialTasks();
  const snapshot = JSON.parse(JSON.stringify(original));
  groupTasks(original);
  assert.deepEqual(original, snapshot);
});

test("示例待办自带放入日期与小步，且实例相互隔离", () => {
  const today = localDateKey(new Date());
  const tasks = initialTasks();
  assert.ok(tasks.every(task => daysBetween(task.createdAt, today) >= 0));
  const planning = tasks.find(task => task.id === "sample-planning");
  assert.equal(planning.steps.length, 3);
  planning.steps[2].done = true;
  assert.equal(initialTasks().find(task => task.id === "sample-planning").steps[2].done, false);
});

test("待办列表隔离实例，空列表进度不产生 NaN", () => {
  assert.deepEqual(taskSummary([]), { total: 0, done: 0, percent: 0 });
  const tasks = initialTasks();
  assert.deepEqual(taskSummary(tasks), { total: 4, done: 1, percent: 25 });
  tasks[0].done = true;
  assert.equal(taskSummary(tasks).percent, 50);
  assert.equal(taskSummary(initialTasks()).percent, 25);
});

test("示例统计的总时长、图表与应用分项保持一致", () => {
  assert.equal(USAGE.today.apps.reduce((sum, app) => sum + app.minutes, 0), USAGE.today.total);
  assert.equal(USAGE.today.bars.reduce((sum, value) => sum + value, 0), USAGE.today.total);
  assert.equal(USAGE.week.bars.reduce((sum, value) => sum + value, 0), 1440);
  assert.equal(USAGE.week.bars.at(-1), USAGE.today.total);
});

test("示例用屏片段与今日汇总、两小时分桶和应用分项一致", () => {
  const now = new Date(2026, 9, 20, 23, 30);
  const summary = usageDaySummary(sampleUsageSegments(now), [], now);
  assert.equal(summary.total, USAGE.today.total);
  assert.deepEqual(summary.apps, USAGE.today.apps.map(({ name, minutes }) => ({ name, minutes })));
  const dayStart = periodRange("day", now).start.getTime();
  const bars = Array(12).fill(0);
  for (const span of summary.spans) for (let time = span.from; time < span.to; time += 60000) bars[Math.floor((time - dayStart) / 7200000)] += 1;
  assert.deepEqual(bars, USAGE.today.bars);
});

test("用屏汇总按日历日裁剪跨午夜片段，夜间足迹取前一晚 23 点至 5 点", () => {
  const anchor = new Date(2026, 9, 20, 12);
  const at = (day, hour, minute = 0) => new Date(2026, 9, day, hour, minute).toISOString();
  const segments = [
    { app: "微信", startedAt: at(19, 23, 50), endedAt: at(20, 0, 20) },
    { app: "浏览器", startedAt: at(20, 4, 50), endedAt: at(20, 5, 10) },
    { app: "微信", startedAt: at(20, 22, 0), endedAt: at(20, 23, 30) },
    { app: "浏览器", startedAt: at(20, 23, 50), endedAt: at(21, 0, 30) },
  ];
  const summary = usageDaySummary(segments, [], anchor);
  assert.equal(summary.total, 20 + 20 + 90 + 10);
  assert.deepEqual(summary.apps, [{ name: "微信", minutes: 110 }, { name: "浏览器", minutes: 30 }]);
  assert.equal(summary.nightMinutes, 30 + 10);
  assert.equal(summary.lastNightUse.getTime(), new Date(2026, 9, 20, 5).getTime());
  assert.deepEqual(usageDaySummary([], [], anchor), { spans: [], apps: [], total: 0, nightMinutes: 0, lastNightUse: null, overlapCount: 0 });
});

test("专注片段按活动段裁剪，重叠计数只算与专注相交的用屏片段", () => {
  const anchor = new Date(2026, 9, 20, 12);
  const at = (hour, minute = 0) => new Date(2026, 9, 20, hour, minute).toISOString();
  const { start, end } = periodRange("day", anchor);
  const records = [
    { startedAt: at(9), endedAt: at(10), segments: [{ startedAt: at(9), endedAt: at(9, 20) }, { startedAt: at(9, 40), endedAt: at(10) }] },
    { startedAt: new Date(2026, 9, 19, 23, 50).toISOString(), endedAt: at(0, 10) },
  ];
  const spans = focusSpans(records, start, end);
  assert.deepEqual(spans, [[start.getTime(), Date.parse(at(0, 10))], [Date.parse(at(9)), Date.parse(at(9, 20))], [Date.parse(at(9, 40)), Date.parse(at(10))]]);
  const segments = [
    { app: "微信", startedAt: at(9, 10), endedAt: at(9, 12) },
    { app: "微信", startedAt: at(9, 25), endedAt: at(9, 35) },
    { app: "微信", startedAt: at(9, 20), endedAt: at(9, 22) },
    { app: "微信", startedAt: at(9, 55), endedAt: at(10, 5) },
  ];
  assert.equal(usageDaySummary(segments, spans, anchor).overlapCount, 2);
});

test("用时页周期汇总覆盖今日本周本月全年，且与按日示例一致", () => {
  const now = new Date(2026, 9, 20, 12);
  const today = usagePeriodSummary([], "today", now);
  assert.equal(today.total, USAGE.today.total);
  assert.deepEqual(today.apps, USAGE.today.apps.map(({ name, minutes }) => ({ name, minutes })));
  assert.equal(sampleUsageSegmentsForDate(now, now).length, sampleUsageSegments(now).length);
  assert.equal(usageDaySummary(sampleUsageSegmentsForDate(new Date(2026, 9, 19), now), [], new Date(2026, 9, 19)).total, USAGE.week.bars[0]);
  const week = usagePeriodSummary([], "week", now);
  assert.equal(week.bars.length, 7);
  assert.deepEqual(week.bars.map(bar => bar.minutes), [210, 204, 192, 198, 216, 240, 204]);
  assert.deepEqual(week.bars.map(bar => bar.label), USAGE.week.labels);
  assert.equal(week.bars[1].current, true);
  assert.equal(week.total, week.bars.reduce((sum, bar) => sum + bar.minutes, 0));
  assert.equal(week.apps.reduce((sum, app) => sum + app.minutes, 0), week.total);
  const month = usagePeriodSummary([], "month", now);
  assert.equal(month.bars.length, 31);
  assert.deepEqual(month.bars.map(bar => bar.label), Array.from({ length: 31 }, (_, index) => String(index + 1)));
  assert.equal(month.bars[19].minutes, USAGE.today.total);
  assert.equal(month.bars[19].current, true);
  assert.equal(month.total, month.bars.reduce((sum, bar) => sum + bar.minutes, 0));
  assert.equal(month.apps.reduce((sum, app) => sum + app.minutes, 0), month.total);
  const year = usagePeriodSummary([], "year", now);
  assert.equal(year.bars.length, 12);
  assert.deepEqual(year.bars.map(bar => bar.label), Array.from({ length: 12 }, (_, month) => `${month + 1}月`));
  assert.equal(year.bars[9].minutes, month.total);
  assert.equal(year.bars[9].current, true);
  assert.equal(year.total, year.bars.reduce((sum, bar) => sum + bar.minutes, 0));
  assert.deepEqual([...USAGE_PERIODS], ["today", "week", "month", "year"]);
  assert.throws(() => usagePeriodSummary([], "all", now), /用时周期/);
});

test("HTML ID 唯一且 app.js 的固定 ID 引用存在", () => {
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const script = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  const ids = Array.from(html.matchAll(/\bid="([^"]+)"/g), match => match[1]);
  assert.equal(ids.length, new Set(ids).size);
  for (const match of script.matchAll(/\$\("([^"]+)"\)/g)) assert.ok(ids.includes(match[1]), `缺失元素 ${match[1]}`);
});

test("原型不含外部资源、动态 HTML 注入或危险脚本执行", () => {
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const script = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "styles.css"), "utf8");
  assert.doesNotMatch(html, /(?:src|href)="https?:\/\//);
  assert.doesNotMatch(css, /@import|url\(/);
  assert.doesNotMatch(script, /innerHTML|outerHTML|insertAdjacentHTML|\beval\s*\(|new Function\s*\(/);
});

test("新增纯接口同时通过 CommonJS 和浏览器 FocusModel 导出", () => {
  const vm = require("node:vm");
  const browser = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(__dirname, "model.js"), "utf8"), browser);
  const common = require("./model.js");
  assert.deepEqual(Object.keys(browser.FocusModel), Object.keys(common));
  assert.equal(Object.isFrozen(browser.FocusModel), true);
  assert.equal(Object.hasOwn(browser.FocusModel, "stepFocusTitle"), false);
  assert.equal(Object.hasOwn(common, "stepFocusTitle"), false);
  for (const name of ["localDateKey", "periodRange", "initialFocusRecords", "selectFocusRecords", "focusSummary", "focusTrend", "focusBreakdown", "monthActivity", "exportFocusCsv", "initialFocusItems", "validateFocusItem", "focusHourDistribution", "validateProgress", "initialProgressEntries", "latestProjectProgress", "allTimeFocusSummary", "completeTask", "setTaskStep", "reopenTask", "groupCompletedTasks"]) {
    assert.equal(typeof browser.FocusModel[name], "function");
    assert.equal(typeof common[name], "function");
  }
});

function focusRecord(id, endedAt, durationMinutes = 25, extra = {}) {
  return {
    id, focusItemId: "focus-reading", focusItemTitle: "阅读", category: "个人成长",
    startedAt: new Date(endedAt.getTime() - durationMinutes * 60000).toISOString(),
    endedAt: endedAt.toISOString(), durationMinutes, source: "session", ...extra,
  };
}

test("本地日期及日周月年区间使用包含起点、不含终点的日历边界", () => {
  const anchor = new Date(2024, 1, 29, 19, 45);
  const snapshot = anchor.getTime();
  assert.equal(localDateKey(anchor), "2024-02-29");
  const expected = {
    day: ["2024-02-29", "2024-03-01"],
    week: ["2024-02-26", "2024-03-04"],
    month: ["2024-02-01", "2024-03-01"],
    year: ["2024-01-01", "2025-01-01"],
  };
  for (const [period, keys] of Object.entries(expected)) {
    const { start, end } = periodRange(period, anchor);
    assert.deepEqual([localDateKey(start), localDateKey(end)], keys);
    assert.equal(start.getHours(), 0);
    assert.equal(end.getHours(), 0);
    const records = [
      focusRecord("before", new Date(start.getTime() - 1)),
      focusRecord("start", start),
      focusRecord("last", new Date(end.getTime() - 1)),
      focusRecord("end", end),
    ];
    assert.deepEqual(selectFocusRecords(records, { period, anchor }).map(record => record.id), ["last", "start"]);
  }
  assert.equal(anchor.getTime(), snapshot);
  for (const period of ["", "today", "quarter", null]) assert.throws(() => periodRange(period, anchor));
  for (const invalid of [new Date(NaN), "2024-02-29", null]) {
    assert.throws(() => periodRange("day", invalid));
    assert.throws(() => localDateKey(invalid));
  }
});

test("周一开周覆盖跨年周和周日，月份和年份向后进位", () => {
  for (const anchor of [new Date(2024, 11, 30), new Date(2025, 0, 5)]) {
    const { start, end } = periodRange("week", anchor);
    assert.deepEqual([localDateKey(start), localDateKey(end)], ["2024-12-30", "2025-01-06"]);
  }
  assert.equal(localDateKey(periodRange("week", new Date(2025, 0, 6)).start), "2025-01-06");
  assert.equal(localDateKey(periodRange("month", new Date(2024, 11, 31)).end), "2025-01-01");
  assert.equal(monthActivity([], new Date(2023, 1, 1)).length, 28);
  assert.equal(monthActivity([], new Date(2024, 1, 1)).length, 29);
  assert.equal(monthActivity([], new Date(2024, 3, 1)).length, 30);
  assert.equal(monthActivity([], new Date(2024, 0, 1)).length, 31);
});

test("跨时区测试使用本地完成日，夏令时日历步进保持午夜边界", () => {
  const script = `
    const assert = require("node:assert/strict");
    const model = require("./model.js");
    const instant = new Date("2024-01-01T01:00:00.000Z");
    assert.equal(model.localDateKey(instant), process.env.EXPECTED_DAY);
    const record = { endedAt: instant.toISOString(), durationMinutes: 25, source: "session" };
    assert.equal(model.selectFocusRecords([record], { period: "day", anchor: instant }).length, 1);
    assert.equal(model.focusSummary([record]).activeDays, 1);
    assert.equal(model.focusTrend([record], "day", instant)[instant.getHours()].minutes, 25);
    assert.equal(model.monthActivity([record], instant).find(day => day.date === process.env.EXPECTED_DAY).minutes, 25);
    if (process.env.TZ === "America/New_York") {
      for (const [anchor, hours, weekHours] of [[new Date(2024, 2, 10, 12), 23, 167], [new Date(2024, 10, 3, 12), 25, 169]]) {
        const range = model.periodRange("day", anchor);
        assert.equal((range.end - range.start) / 3600000, hours);
        assert.equal(range.end.getHours(), 0);
        const week = model.periodRange("week", anchor);
        assert.equal((week.end - week.start) / 3600000, weekHours);
        assert.equal(model.focusTrend([], "day", anchor).length, 24);
        assert.equal(model.focusTrend([], "week", anchor).length, 7);
      }
      const repeated = ["2024-11-03T05:30:00Z", "2024-11-03T06:30:00Z"].map(endedAt => ({ endedAt, durationMinutes: 25 }));
      assert.equal(model.focusTrend(repeated, "day", new Date(2024, 10, 3))[1].minutes, 50);
    }
  `;
  for (const [timezone, day] of [["America/New_York", "2023-12-31"], ["Asia/Shanghai", "2024-01-01"]]) {
    execFileSync(process.execPath, ["-e", script], { cwd: __dirname, env: { ...process.env, TZ: timezone, EXPECTED_DAY: day } });
  }
});

test("示例记录确定且独立，今天恰好三次共 75 分钟并覆盖近 60 天", () => {
  const now = new Date(2024, 5, 15, 0, 1);
  const records = initialFocusRecords(now);
  assert.deepEqual(records, initialFocusRecords(now));
  assert.equal(new Set(records.map(record => record.id)).size, records.length);
  assert.equal(records.length, 132);
  assert.equal(new Set(records.map(record => localDateKey(new Date(record.endedAt)))).size, 52);
  assert.equal(allTimeFocusSummary(records, now).calendarDays, 60);
  assert.ok(new Set(records.map(record => record.durationMinutes)).size > 1);
  assert.ok(new Set(records.map(record => record.category)).size > 1);
  const today = selectFocusRecords(records, { period: "day", anchor: now });
  assert.deepEqual(focusSummary(today), { minutes: 75, count: 3, activeDays: 1, averageMinutes: 75 });
  assert.ok(today.every(record => record.durationMinutes === 25));
  assert.equal(selectFocusRecords(records, { period: "year", anchor: now, includeSamples: false }).length, 0);
  const oldest = new Date(Math.min(...records.map(record => Date.parse(record.endedAt))));
  assert.ok(localDateKey(oldest) <= "2024-04-17");
  for (const record of records) {
    assert.deepEqual(Object.keys(record).sort(), ["id", "category", "startedAt", "endedAt", "durationMinutes", "source", "timerMode", "focusItemTitle", "focusItemId", "targetMinutes", "durationSeconds", "segments"].sort());
    assert.equal(record.timerMode, "countdown");
    const project = initialFocusItems().find(item => item.id === record.focusItemId);
    assert.ok(project);
    assert.equal(record.focusItemTitle, project.title);
    assert.equal(record.category, project.category);
    assert.equal(record.targetMinutes, record.durationMinutes);
    assert.equal(record.durationSeconds, record.durationMinutes * 60);
    assert.deepEqual(record.segments, [{ startedAt: record.startedAt, endedAt: record.endedAt }]);
    assert.equal(record.source, "sample");
    for (const field of ["taskId", "taskTitle", "taskStepId"]) assert.equal(Object.hasOwn(record, field), false);
    assert.equal(Date.parse(record.endedAt) - Date.parse(record.startedAt), record.durationMinutes * 60000);
    assert.ok(localDateKey(new Date(record.endedAt)) <= localDateKey(now));
  }
  records[0].focusItemTitle = "已修改";
  assert.notEqual(initialFocusRecords(now)[0].focusItemTitle, "已修改");
  assert.equal(now.getTime(), new Date(2024, 5, 15, 0, 1).getTime());
});

test("筛选排除示例并按完成时间降序，汇总按活跃日平均", () => {
  const anchor = new Date(2024, 1, 15);
  const records = [
    focusRecord("a", new Date(2024, 1, 1, 9), 25),
    focusRecord("b", new Date(2024, 1, 1, 12), 35, { source: "sample" }),
    focusRecord("c", new Date(2024, 1, 3, 12), 30),
  ];
  assert.deepEqual(selectFocusRecords(records, { period: "month", anchor }).map(record => record.id), ["c", "b", "a"]);
  assert.deepEqual(selectFocusRecords(records, { period: "month", anchor, includeSamples: false }).map(record => record.id), ["c", "a"]);
  assert.deepEqual(focusSummary(records), { minutes: 90, count: 3, activeDays: 2, averageMinutes: 45 });
  assert.deepEqual(focusSummary([]), { minutes: 0, count: 0, activeDays: 0, averageMinutes: 0 });
});

test("趋势以完成时间整笔入箱，按小时、日期和月份补齐零值", () => {
  const anchor = new Date(2024, 1, 29);
  const record = focusRecord("cross", new Date(2024, 1, 29, 0, 10), 25);
  const records = [record, focusRecord("outside", new Date(2024, 2, 1), 40)];
  const day = focusTrend(records, "day", anchor);
  assert.equal(day.length, 24);
  assert.deepEqual(day[0], { key: "00", label: "00:00", minutes: 25 });
  assert.deepEqual(day[23], { key: "23", label: "23:00", minutes: 0 });
  assert.equal(day.reduce((sum, item) => sum + item.minutes, 0), 25);
  const week = focusTrend([record], "week", anchor);
  assert.equal(week.length, 7);
  assert.equal(week[0].key, "2024-02-26");
  assert.equal(week[0].label, "02-26");
  const month = focusTrend(records, "month", anchor);
  assert.equal(month.length, 29);
  assert.deepEqual(month[28], { key: "2024-02-29", label: "29", minutes: 25 });
  const year = focusTrend(records, "year", anchor);
  assert.equal(year.length, 12);
  assert.deepEqual(year[1], { key: "2024-02", label: "02", minutes: 25 });
  assert.deepEqual(year[2], { key: "2024-03", label: "03", minutes: 40 });
  for (const period of ["day", "week", "month", "year"]) {
    assert.ok(focusTrend([], period, anchor).every(item => item.minutes === 0));
  }
  assert.throws(() => focusTrend([], "invalid", anchor));
});

test("分类和专注项分组按分钟降序，平手维持首次出现顺序，支持特殊名称", () => {
  const records = [
    focusRecord("a", new Date(2024, 1, 1), 25, { category: "工作", focusItemTitle: "__proto__" }),
    focusRecord("b", new Date(2024, 1, 2), 50, { category: "生活", focusItemTitle: "第二项" }),
    focusRecord("c", new Date(2024, 1, 3), 25, { category: "工作", focusItemTitle: "__proto__" }),
    focusRecord("d", new Date(2024, 1, 4), 10, { category: "个人成长", focusItemTitle: "第三项" }),
  ];
  assert.deepEqual(focusBreakdown(records, "category"), [
    { name: "工作", minutes: 50, count: 2 }, { name: "生活", minutes: 50, count: 1 }, { name: "个人成长", minutes: 10, count: 1 },
  ]);
  assert.deepEqual(focusBreakdown(records, "focusItemTitle"), [
    { name: "__proto__", minutes: 50, count: 2 }, { name: "第二项", minutes: 50, count: 1 }, { name: "第三项", minutes: 10, count: 1 },
  ]);
  assert.deepEqual(focusBreakdown([], "category"), []);
  assert.deepEqual(focusBreakdown([], "focusItemTitle"), []);
  for (const field of ["source", "taskTitle", "taskId"]) {
    assert.throws(() => focusBreakdown(records, field), { message: "请选择分类或专注项分组。" });
  }
});

test("汇总、趋势、分类和月日历总和一致，所有 API 均不修改输入", () => {
  const anchor = new Date(2024, 1, 29, 12);
  const records = Object.freeze(initialFocusRecords(anchor).map(Object.freeze));
  const snapshot = JSON.stringify(records);
  const anchorTime = anchor.getTime();
  for (const period of ["day", "week", "month", "year"]) {
    const selected = selectFocusRecords(records, { period, anchor });
    const summary = focusSummary(selected);
    assert.equal(focusTrend(records, period, anchor).reduce((sum, item) => sum + item.minutes, 0), summary.minutes);
    for (const field of ["category", "focusItemTitle"]) {
      const breakdown = focusBreakdown(selected, field);
      assert.equal(breakdown.reduce((sum, item) => sum + item.minutes, 0), summary.minutes);
      assert.equal(breakdown.reduce((sum, item) => sum + item.count, 0), summary.count);
    }
  }
  const calendar = monthActivity(records, anchor);
  const summary = focusSummary(selectFocusRecords(records, { period: "month", anchor }));
  assert.equal(calendar.reduce((sum, day) => sum + day.minutes, 0), summary.minutes);
  assert.equal(calendar.reduce((sum, day) => sum + day.count, 0), summary.count);
  assert.deepEqual(monthActivity([], anchor)[0], { date: "2024-02-01", minutes: 0, count: 0 });
  assert.equal(calendar.at(-1).date, "2024-02-29");
  exportFocusCsv(records);
  assert.equal(JSON.stringify(records), snapshot);
  assert.equal(anchor.getTime(), anchorTime);
});

test("CSV 使用 BOM、中文表头、CRLF 和双引号转义，并阻止用户文本公式注入", () => {
  const record = focusRecord("csv", new Date(2024, 1, 29, 12, 30), 25, {
    focusItemTitle: '读书,"笔记"\r\n下一行', category: "个人成长", source: "sample",
  });
  const header = '\uFEFF"日期","分类","开始时间","结束时间","时长（分钟）","来源","计时模式","专注项","目标时长（分钟）","时长（秒）","学习进度","完成度（%）","进度更新时间"\r\n';
  assert.equal(exportFocusCsv([]), header);
  assert.equal(exportFocusCsv([record]), header + `"2024-02-29","个人成长","2024-02-29 12:05:00","2024-02-29 12:30:00","25","示例","倒计时","读书,""笔记""\r\n下一行","25","1500","","",""\r\n`);
  for (const text of ['=1+1', '+SUM(A1)', '-1+2', '@SUM(A1)', '  =1+1', '\t=1+1', '\r\n+1', '\u00a0@SUM(A1)', '="引号,换行\n"']) {
    const csv = exportFocusCsv([{ ...record, category: text, focusItemTitle: text, source: "session" }]);
    const escaped = `"'${text.replaceAll('"', '""')}"`;
    assert.ok(csv.includes(`"2024-02-29",${escaped},"2024-02-29 12:05:00"`));
    assert.ok(csv.endsWith(`,"专注计时","倒计时",${escaped},"25","1500","","",""\r\n`));
  }
});

test("CSV 十三列表头与每行逐列对齐，缺失专注项不回退待办名称", () => {
  const records = ["独立项目", undefined, null, ""].map((focusItemTitle, index) => Object.freeze(focusRecord(`csv-${index}`, new Date(2024, 1, 29, 12, 30), 25, {
    focusItemTitle, taskId: "legacy-task", taskTitle: "旧待办名称", timerMode: "countup", targetMinutes: 50, durationSeconds: 1500,
    progress: { note: '笔记,"引号"\r\n下一行', percent: 0, updatedAt: "2024-03-01T10:00:00Z" },
  })));
  const snapshot = JSON.stringify(records);
  const csv = exportFocusCsv(records);
  const rows = [];
  let row = [];
  let consumed = 1;
  for (const match of csv.matchAll(/"((?:[^"]|"")*)"(,|\r\n)/g)) {
    assert.equal(match.index, consumed);
    consumed += match[0].length;
    row.push(match[1].replaceAll('""', '"'));
    if (match[2] === "\r\n") {
      rows.push(row);
      row = [];
    }
  }
  assert.equal(consumed, csv.length);
  assert.equal(rows.length, records.length + 1);
  assert.deepEqual(rows[0], ["日期", "分类", "开始时间", "结束时间", "时长（分钟）", "来源", "计时模式", "专注项", "目标时长（分钟）", "时长（秒）", "学习进度", "完成度（%）", "进度更新时间"]);
  for (const [index, record] of records.entries()) {
    assert.equal(rows[index + 1].length, rows[0].length);
    assert.deepEqual(rows[index + 1], ["2024-02-29", "个人成长", "2024-02-29 12:05:00", "2024-02-29 12:30:00", "25", "专注计时", "正计时", record.focusItemTitle ?? "", "50", "1500", record.progress.note, "0", record.progress.updatedAt]);
  }
  assert.doesNotMatch(csv, /旧待办名称|legacy-task/);
  assert.equal(JSON.stringify(records), snapshot);
});

test("专注项独立可复用，输入清理且不携带待办字段", () => {
  const items = initialFocusItems();
  assert.equal(items.length, 3);
  assert.deepEqual(items[0], { id: "focus-reading", title: "Spring Boot 实战", category: "个人成长", timerMode: "countdown", durationMinutes: 25 });
  assert.deepEqual(items[1], { id: "focus-coding", title: "个人 APP 开发", category: "工作", timerMode: "countup", durationMinutes: 50 });
  assert.deepEqual(items[2], { id: "focus-exercise", title: "算法与数据结构", category: "个人成长", timerMode: "countdown", durationMinutes: 15 });
  assert.ok(LIMITS.maxFocusItems >= items.length);
  items[0].title = "修改";
  assert.equal(initialFocusItems()[0].title, "Spring Boot 实战");
  assert.equal(initialTasks()[0].title, "阅读《原子习惯》");
  const valid = { id: "ignored", title: "  阅读  ", category: "个人成长", timerMode: "countup", durationMinutes: "120", done: true };
  assert.deepEqual(validateFocusItem(valid), { title: "阅读", category: "个人成长", timerMode: "countup", durationMinutes: 120 });
  for (const title of ["", "  ", "a".repeat(81)]) assert.throws(() => validateFocusItem({ ...valid, title }));
  assert.equal(validateFocusItem({ ...valid, title: "a".repeat(80), durationMinutes: 1 }).title.length, 80);
  for (const durationMinutes of [0, -1, 121, 1.5, "", "bad", Infinity, null]) assert.throws(() => validateFocusItem({ ...valid, durationMinutes }));
  for (const timerMode of ["focus", "short", "", null]) assert.throws(() => validateFocusItem({ ...valid, timerMode }));
  assert.throws(() => validateFocusItem({ ...valid, category: "未知" }));
});

test("正计时达到目标继续运行，实际秒数向下取整且只手动完成一次", () => {
  const { timer, advance } = fixture();
  assert.equal(timer.timerMode, "countdown");
  timer.configureFocus({ timerMode: "countup", durationMinutes: 1 });
  assert.equal(timer.hasProgress, false);
  assert.equal(timer.elapsedSeconds, 0);
  assert.equal(timer.finish(), null);
  timer.start();
  advance(999);
  assert.equal(timer.elapsedMs, 999);
  assert.equal(timer.elapsedSeconds, 0);
  assert.equal(timer.hasProgress, true);
  assert.equal(timer.finish(), null);
  assert.equal(timer.running, true);
  assert.equal(timer.completed, false);
  advance(59001);
  assert.equal(timer.targetReached, true);
  assert.equal(timer.remainingMs, 0);
  assert.equal(timer.tick(), null);
  assert.equal(timer.running, true);
  assert.equal(timer.completed, false);
  advance(2499);
  assert.equal(timer.elapsedMs, 62499);
  assert.equal(timer.elapsedSeconds, 62);
  assert.deepEqual(timer.finish(), { mode: "focus", minutes: 62 / 60 });
  assert.equal(timer.running, false);
  assert.equal(timer.deadline, null);
  assert.equal(timer.completed, true);
  advance(10000);
  assert.equal(timer.elapsedMs, 62499);
  assert.equal(timer.finish(), null);
  assert.equal(timer.tick(), null);
  assert.equal(timer.start(), false);
});

test("正计时暂停排除等待，暂停状态可提前完成，重置彻底清空进度", () => {
  const { timer, advance } = fixture();
  timer.configureFocus({ timerMode: "countup", durationMinutes: 50 });
  timer.start();
  advance(750);
  timer.pause();
  advance(900000);
  assert.equal(timer.elapsedMs, 750);
  assert.equal(timer.finish(), null);
  assert.equal(timer.running, false);
  timer.start();
  advance(500);
  timer.pause();
  assert.equal(timer.elapsedMs, 1250);
  assert.equal(timer.targetReached, false);
  assert.deepEqual(timer.finish(), { mode: "focus", minutes: 1 / 60 });
  timer.reset();
  assert.equal(timer.elapsedMs, 0);
  assert.equal(timer.hasProgress, false);
  assert.equal(timer.targetReached, false);
  assert.equal(timer.completed, false);
  assert.equal(timer.remainingMs, 3000000);
  assert.equal(timer.timerMode, "countup");
  assert.equal(timer.start(), true);
  advance(1000);
  assert.deepEqual(timer.finish(), { mode: "focus", minutes: 1 / 60 });
});

test("配置专注项原子校验并回到专注模式，休息仍然倒计时且限制进度", () => {
  const { timer, advance } = fixture();
  timer.selectMode("long");
  timer.start();
  advance(1500);
  const before = { durations: { ...timer.durations }, mode: timer.mode, timerMode: timer.timerMode, deadline: timer.deadline };
  for (const config of [{ timerMode: "bad", durationMinutes: 1 }, ...[0, 121, 1.5, "", NaN].map(durationMinutes => ({ timerMode: "countup", durationMinutes }))]) {
    assert.throws(() => timer.configureFocus(config));
    assert.deepEqual({ durations: timer.durations, mode: timer.mode, timerMode: timer.timerMode, deadline: timer.deadline }, before);
    assert.equal(timer.running, true);
    assert.equal(timer.elapsedMs, 1500);
  }
  timer.configureFocus({ timerMode: "countup", durationMinutes: "120" });
  assert.equal(timer.mode, "focus");
  assert.equal(timer.totalMs, 7200000);
  assert.equal(timer.running, false);
  assert.equal(timer.elapsedMs, 0);
  assert.equal(timer.durations.long, 15);
  for (const mode of ["short", "long"]) {
    timer.selectMode(mode);
    timer.start();
    advance(timer.totalMs + 1000);
    assert.equal(timer.elapsedMs, timer.totalMs);
    assert.equal(timer.targetReached, false);
    assert.equal(timer.finish(), null);
    assert.deepEqual(timer.tick(), { mode, minutes: MODES[mode] });
  }
  timer.configureFocus({ timerMode: "countdown", durationMinutes: 1 });
  timer.start();
  advance(70000);
  assert.equal(timer.elapsedSeconds, 60);
  assert.equal(timer.finish(), null);
  assert.deepEqual(timer.tick(), { mode: "focus", minutes: 1 });
  timer.configureFocus({ timerMode: "countup", durationMinutes: 1 });
  assert.equal(timer.completed, false);
  assert.equal(timer.hasProgress, false);
});

function activeRecord(id, segments, durationSeconds, extra = {}) {
  return focusRecord(id, new Date(segments.at(-1).endedAt), durationSeconds / 60, {
    startedAt: segments[0].startedAt, durationSeconds, segments, timerMode: "countup", ...extra,
  });
}

function localSegment(year, month, day, hour, minute, durationMs) {
  const start = new Date(year, month, day, hour, minute);
  return { startedAt: start.toISOString(), endedAt: new Date(start.getTime() + durationMs).toISOString() };
}

function closeMinutes(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);
}

test("小时分布按活动片段跨小时和午夜分摊，不把暂停计入且不再裁剪日期", () => {
  const segments = [localSegment(2024, 1, 28, 23, 50, 20 * 60000), localSegment(2024, 1, 29, 1, 50, 20 * 60000)];
  const record = activeRecord("paused", segments, 2400);
  const snapshot = JSON.stringify(record);
  const selected = selectFocusRecords([record], { period: "day", anchor: new Date(2024, 1, 29) });
  const bins = focusHourDistribution(selected);
  assert.equal(bins.length, 24);
  for (let hour = 0; hour < 24; hour += 1) {
    const key = String(hour).padStart(2, "0");
    assert.deepEqual(bins[hour], { key, label: `${key}:00`, minutes: [0, 1, 2, 23].includes(hour) ? 10 : 0 });
  }
  assert.equal(bins.reduce((sum, bin) => sum + bin.minutes, 0), 40);
  assert.equal(focusTrend([record], "day", new Date(2024, 1, 29))[2].minutes, 40);
  assert.ok(focusHourDistribution([]).every(bin => bin.minutes === 0));
  assert.equal(JSON.stringify(record), snapshot);
});

test("秒级统计不丢失小数，片段毫秒差异按记录秒数归一化", () => {
  const anchor = new Date(2024, 1, 29, 12);
  const records = Array.from({ length: 60 }, (_, index) => activeRecord(String(index), [localSegment(2024, 1, 29, 9, 0, 1000)], 1));
  assert.equal(focusSummary(records).minutes, 1);
  assert.equal(focusSummary(records).averageMinutes, 1);
  assert.equal(focusTrend(records, "day", anchor)[9].minutes, 1);
  assert.equal(focusBreakdown(records, "focusItemTitle")[0].minutes, 1);
  assert.equal(monthActivity(records, anchor).at(-1).minutes, 1);
  assert.equal(focusHourDistribution(records)[9].minutes, 1);
  for (const apiMinutes of [focusSummary(records.slice(0, 1)).minutes, focusHourDistribution(records.slice(0, 1))[9].minutes]) closeMinutes(apiMinutes, 1 / 60);
  const segment = { startedAt: new Date(2024, 1, 29, 9, 59, 59, 500).toISOString(), endedAt: new Date(2024, 1, 29, 10, 0, 0, 750).toISOString() };
  const normalized = focusHourDistribution([activeRecord("fraction", [segment], 1)]);
  closeMinutes(normalized[9].minutes, 0.4 / 60);
  closeMinutes(normalized[10].minutes, 0.6 / 60);
  closeMinutes(normalized.reduce((sum, bin) => sum + bin.minutes, 0), 1 / 60);
  assert.equal(focusSummary([focusRecord("a", anchor, 0.1), focusRecord("b", anchor, 0.2)]).minutes, 0.3);
});

test("旧记录按起止跨度比例分摊，跨度无效则使用开始时间加实际时长", () => {
  const record = focusRecord("legacy", new Date(2024, 1, 29, 11), 30, { startedAt: new Date(2024, 1, 29, 9).toISOString() });
  const bins = focusHourDistribution([record]);
  assert.equal(bins[9].minutes, 15);
  assert.equal(bins[10].minutes, 15);
  const fallback = focusHourDistribution([{ ...record, endedAt: record.startedAt }]);
  assert.equal(fallback[9].minutes, 30);
});

test("周月年小时分布使用前置完成日期及来源筛选且与汇总一致", () => {
  const anchor = new Date(2024, 5, 15);
  const records = [...initialFocusRecords(anchor), activeRecord("real", [localSegment(2024, 5, 15, 8, 59, 61000)], 61)];
  for (const period of ["week", "month", "year"]) {
    for (const includeSamples of [true, false]) {
      const selected = selectFocusRecords(records, { period, anchor, includeSamples });
      const total = focusHourDistribution(selected).reduce((sum, bin) => sum + bin.minutes, 0);
      closeMinutes(total, focusSummary(selected).minutes);
    }
  }
});

test("小时分布按真实流逝时间处理夏令时跳过、重复及半小时转换", () => {
  const script = `
    const assert = require("node:assert/strict");
    const { focusHourDistribution } = require("./model.js");
    const cases = process.env.TZ === "America/New_York" ? [
      ["2024-03-10T06:30:00Z", "2024-03-10T07:30:00Z", { 1: 30, 2: 0, 3: 30 }],
      ["2024-11-03T04:30:00Z", "2024-11-03T07:30:00Z", { 0: 30, 1: 120, 2: 30 }],
      ["2024-11-03T05:45:00Z", "2024-11-03T06:15:00Z", { 1: 30 }],
    ] : [
      ["2024-04-06T14:30:00Z", "2024-04-06T16:00:00Z", { 1: 60, 2: 30 }],
      ["2024-10-05T15:00:00Z", "2024-10-05T16:00:00Z", { 1: 30, 2: 30 }],
    ];
    for (const [startedAt, endedAt, expected] of cases) {
      const durationSeconds = (Date.parse(endedAt) - Date.parse(startedAt)) / 1000;
      const bins = focusHourDistribution([{ startedAt, endedAt, durationSeconds, durationMinutes: durationSeconds / 60, segments: [{ startedAt, endedAt }] }]);
      for (const [hour, minutes] of Object.entries(expected)) assert.equal(bins[hour].minutes, minutes);
      assert.equal(bins.reduce((sum, bin) => sum + bin.minutes, 0), durationSeconds / 60);
    }
  `;
  for (const TZ of ["America/New_York", "Australia/Lord_Howe"]) execFileSync(process.execPath, ["-e", script], { cwd: __dirname, env: { ...process.env, TZ } });
});

test("小时分布所有小时的小数舍入后仍保持总秒数", () => {
  const segments = Array.from({ length: 24 }, (_, hour) => localSegment(2024, 1, 29, hour, 0, 1001));
  const bins = focusHourDistribution([activeRecord("rounding", segments, 24)]);
  assert.ok(Math.abs(bins.reduce((sum, bin) => sum + bin.minutes, 0) - 24 / 60) < 1e-9);
});

test("计时进度读取不倒退，旧剩余毫秒写入和时长重设保持兼容", () => {
  const { timer, advance } = fixture();
  timer.configureFocus({ timerMode: "countup", durationMinutes: 1 });
  timer.start();
  advance(2000);
  assert.equal(timer.elapsedMs, 2000);
  advance(-500);
  assert.equal(timer.elapsedMs, 2000);
  timer.pause();
  assert.equal(timer.elapsedMs, 2000);
  timer.start();
  advance(500);
  assert.equal(timer.elapsedMs, 2500);
  timer.setDurations({ focus: 2, short: 3, long: 4 });
  assert.equal(timer.timerMode, "countup");
  assert.equal(timer.hasProgress, false);
  assert.equal(timer.remainingMs, 120000);
  timer.configureFocus({ timerMode: "countdown", durationMinutes: 1 });
  timer.remainingMs = 1000;
  timer.start();
  advance(1000);
  assert.deepEqual(timer.tick(), { mode: "focus", minutes: 1 });
});

test("CSV 在基础六列后追加模式、独立专注项、目标和实际整秒", () => {
  const record = focusRecord("csv-seconds", new Date(2024, 1, 29, 12), 61 / 60, {
    timerMode: "countup", focusItemTitle: "编程", targetMinutes: 50, durationSeconds: 61,
  });
  assert.ok(exportFocusCsv([record]).endsWith(',"专注计时","正计时","编程","50","61","","",""\r\n'));
  assert.ok(exportFocusCsv([{ ...record, timerMode: "countdown", durationMinutes: 25, durationSeconds: 1500 }]).endsWith(',"专注计时","倒计时","编程","50","1500","","",""\r\n'));
});

test("全部周期只取截至今天的记录，范围从首个完成日到明天零点，按月趋势补齐空月", () => {
  const { allTimeRecords, allTimeRange, focusMonthlyTrend } = require("./model.js");
  const now = new Date(2026, 9, 16, 12);
  const at = (month, day, hour = 9) => new Date(2026, month, day, hour).toISOString();
  const records = Object.freeze([
    Object.freeze({ id: "a", endedAt: at(7, 30), durationMinutes: 30 }),
    Object.freeze({ id: "b", endedAt: at(9, 16, 10), durationMinutes: 25 }),
    Object.freeze({ id: "future", endedAt: at(9, 17), durationMinutes: 60 }),
  ]);
  assert.deepEqual(allTimeRecords(records, now).map(record => record.id), ["b", "a"]);
  const range = allTimeRange(records, now);
  assert.deepEqual([localDateKey(range.start), localDateKey(range.end)], ["2026-08-30", "2026-10-17"]);
  assert.equal(allTimeRange([], now), null);
  const trend = focusMonthlyTrend(records, now);
  assert.deepEqual(trend.map(bin => [bin.key, bin.label, bin.minutes]), [["2026-08", "8月", 30], ["2026-09", "9月", 0], ["2026-10", "10月", 25]]);
  assert.deepEqual(focusMonthlyTrend([], now), []);
  assert.equal(focusMonthlyTrend([{ endedAt: new Date(2025, 11, 31).toISOString(), durationMinutes: 5 }], now)[0].label, "25年12月");
});

test("B 站音乐缓存解析优先分 P 标题，并使用本地元数据回退", () => {
  const { parseBilibiliMusicEntry, bilibiliMusicCandidateTitle } = require("./model.js");
  const sample = JSON.stringify({
    title: "【囧菌翻唱】东京不太热", owner_name: "封茗囧菌", total_time_milli: 225186,
    is_completed: true, bvid: "BV1as411D7rn", page_data: { cid: 3533764, part: "【囧菌翻唱】东京不太热" },
  });
  const metadata = parseBilibiliMusicEntry(sample, "c_3533764");
  assert.deepEqual(metadata, { title: "【囧菌翻唱】东京不太热", artist: "封茗囧菌", referenceSeconds: 225,
    completed: true, bvid: "BV1as411D7rn", cid: 3533764 });
  assert.equal(bilibiliMusicCandidateTitle(metadata, "16", 1), metadata.title);
  assert.equal(bilibiliMusicCandidateTitle(metadata, "16", 2), `${metadata.title}（16）`);
  assert.equal(parseBilibiliMusicEntry(JSON.stringify({ ...JSON.parse(sample), is_completed: false }), "c_3533764").completed, false);
});

test("B 站音乐缓存缺少或损坏 entry.json 时不阻止标题回退", () => {
  const { parseBilibiliMusicEntry } = require("./model.js");
  assert.deepEqual(parseBilibiliMusicEntry("not-json", " c_3533764 "), {
    title: "c_3533764", artist: "", referenceSeconds: 0, completed: true, bvid: "", cid: 0,
  });
  assert.deepEqual(parseBilibiliMusicEntry(JSON.stringify({ title: " 主标题 ", owner_name: " UP ", page_data: { part: "  " } }), ""), {
    title: "主标题", artist: "UP", referenceSeconds: 0, completed: true, bvid: "", cid: 0,
  });
  assert.equal(parseBilibiliMusicEntry(null, "").title, "未命名音频");
});

test("B 站共享目录识别单个、并列与整个 download 缓存，并按已导入 cid 去重", () => {
  const { bilibiliMusicCacheCid, importedBilibiliMusicCids, bilibiliMusicSourceCid, bilibiliMusicCacheRoots, parseBilibiliMusicEntry } = require("./model.js");
  assert.equal(bilibiliMusicCacheCid(" c_3533764 "), 3533764);
  assert.equal(bilibiliMusicCacheCid("16"), 0);
  assert.equal(bilibiliMusicCacheCid("c_0"), 0);
  assert.equal(bilibiliMusicCacheCid("c_12a"), 0);
  assert.equal(bilibiliMusicSourceCid(parseBilibiliMusicEntry(null, "c_42"), "c_42"), 42);
  assert.equal(bilibiliMusicSourceCid({ cid: 7 }, "c_42"), 7);
  assert.deepEqual(new Set(bilibiliMusicCacheRoots([
    "导入/c_3533764/entry.json", "导入/c_3533764/16/audio.m4s",
    "导入/av8/c_43/16/audio.m4s", "导入/download/av9/c_42/32/audio.m4s",
    "导入/extra/download/av9/c_99/32/audio.m4s", "导入/c_0/16/audio.m4s", "导入/other/video.m4s",
  ])), new Set(["导入/c_3533764", "导入/av8/c_43", "导入/download/av9/c_42"]));
  assert.deepEqual(bilibiliMusicCacheRoots(["c_7/16/audio.m4s"]), ["c_7"]);
  assert.deepEqual([...importedBilibiliMusicCids([{ sourceCid: 7 }, { sourceCid: 0 }, {}])], [7]);
});

test("歌单名称与曲目规则和 Android 同口径", () => {
  const { MUSIC_PLAYLIST_NAME_MAX, initialMusicPlaylists, validateMusicPlaylist, musicQueueMove, musicQueueRemove } = require("./model.js");
  const existing = [{ id: "one", name: "通勤路上", trackIds: [] }];
  assert.equal(MUSIC_PLAYLIST_NAME_MAX, 30);
  assert.deepEqual(validateMusicPlaylist({ id: "two", name: "  散步时听  ", trackIds: ["a", "a", "b"] }, existing, ["a", "b"]),
    { id: "two", name: "散步时听", trackIds: ["a", "b"] });
  assert.throws(() => validateMusicPlaylist({ id: "two", name: "通勤路上", trackIds: [] }, existing, ["a"]), /同名/);
  assert.throws(() => validateMusicPlaylist({ id: "two", name: " ", trackIds: [] }, existing, ["a"]), /名称/);
  assert.throws(() => validateMusicPlaylist({ id: "two", name: "x".repeat(31), trackIds: [] }, existing, ["a"]), /30/);
  assert.throws(() => validateMusicPlaylist({ id: "two", name: "新歌单", trackIds: ["missing"] }, existing, ["a"]), /不在曲库/);
  assert.deepEqual(musicQueueMove(["a", "b", "c"], 0, 2), ["b", "c", "a"]);
  assert.deepEqual(musicQueueRemove(["a", "b", "c"], 1), ["a", "c"]);
  const samples = initialMusicPlaylists();
  assert.equal(samples.length, 6);
  assert.ok(samples.every(item => item.sample && item.trackIds.length === 4));
});

test("删除曲库歌曲会清理收听、歌单和队列引用，但不触碰源文件", () => {
  const { musicLibraryRemove, musicQueueRemoveTrack } = require("./model.js");
  const tracks = [{ id: "a" }, { id: "b" }];
  const listens = [{ id: "l1", trackId: "a" }, { id: "l2", trackId: "b" }];
  const playlists = [{ id: "p", name: "通勤", trackIds: ["a", "b", "a"] }];
  assert.deepEqual(musicLibraryRemove("a", tracks, listens, playlists), {
    tracks: [{ id: "b" }], listens: [{ id: "l2", trackId: "b" }],
    playlists: [{ id: "p", name: "通勤", trackIds: ["b"] }],
  });
  assert.deepEqual(musicQueueRemoveTrack(["a", "b", "a"], "a"), ["b"]);
  assert.throws(() => musicLibraryRemove("missing", tracks, listens, playlists), /不在曲库/);
  assert.equal(playlists[0].trackIds.length, 3);
});

test("音乐队列编辑保留当前曲，收听记录只累计真实播放时间", () => {
  const { MUSIC_PLAY_MODES, musicQueueMove, musicQueueSections, musicQueueMoveUpcoming, musicQueueRemove, musicQueueClearUpcoming, musicQueueNextId, musicListenSeconds, musicListenRecordable, musicListeningSummary } = require("./model.js");
  assert.deepEqual(MUSIC_PLAY_MODES.map(mode => mode.id), ["sequential", "repeat-all", "repeat-one", "shuffle"]);
  const ids = ["a", "b", "c"];
  assert.deepEqual(musicQueueSections(ids, "b"), { playedIds: ["a"], currentId: "b", upcomingIds: ["c"] });
  assert.deepEqual(musicQueueSections(ids, null), { playedIds: [], currentId: null, upcomingIds: ids });
  assert.deepEqual(musicQueueMoveUpcoming(ids, "a", 0, 1), ["a", "c", "b"]);
  assert.deepEqual(musicQueueMoveUpcoming(ids, "b", 0, 1), ids);
  assert.deepEqual(musicQueueMove(ids, 1, 0), ["b", "a", "c"]);
  assert.deepEqual(musicQueueMove(ids, -1, 2), ids);
  assert.deepEqual(musicQueueRemove(ids, 1), ["a", "c"]);
  assert.deepEqual(musicQueueClearUpcoming(ids, "b"), ["b"]);
  assert.deepEqual(musicQueueClearUpcoming(ids, null), []);
  assert.equal(musicQueueNextId(ids, "b", false), "c");
  assert.equal(musicQueueNextId(ids, "c", false), null);
  assert.equal(musicQueueNextId(ids, "c", true), "a");
  assert.equal(musicListenSeconds(8500, 1000, 1499), 8);
  assert.equal(musicListenSeconds(8500, 1000, 2500), 10);
  assert.equal(musicListenSeconds(8500, null, 99999), 8);
  assert.equal(musicListenRecordable(9), false);
  assert.equal(musicListenRecordable(10), true);
  const local = { id: "local", title: "本机音频", artist: "UP 主", seconds: 100 };
  const actual = [{ trackId: "local", playedAt: new Date(2026, 9, 30, 8).toISOString(), seconds: 12 }];
  assert.equal(musicListeningSummary(actual, "day", new Date(2026, 9, 30, 12), [local]).seconds, 12);
  assert.equal(musicListeningSummary(actual, "day", new Date(2026, 9, 30, 12)).plays, 0);
});

test("推荐候选优先猜真实最爱，无有效记录时回退曲库且不修改输入", () => {
  const { musicSuggestion } = require("./model.js");
  const tracks = [
    { id: "first", title: "甲", artist: "歌手 A", seconds: 100 },
    { id: "second", title: "乙", artist: "歌手 B", seconds: 200 },
    { id: "third", title: "丙", artist: "歌手 C", seconds: 300 },
  ];
  const at = hour => new Date(Date.UTC(2026, 9, 30, hour)).toISOString();
  const records = Object.freeze([
    Object.freeze({ trackId: "second", playedAt: at(8), seconds: 999 }),
    Object.freeze({ trackId: "first", playedAt: at(9), seconds: 10 }),
    Object.freeze({ trackId: "first", playedAt: at(10), seconds: 10 }),
    Object.freeze({ trackId: "missing", playedAt: at(11), seconds: 9999 }),
  ]);
  const snapshot = JSON.stringify(records);
  assert.deepEqual(musicSuggestion(records, tracks), { track: tracks[0], personalized: true });
  assert.deepEqual(musicSuggestion([
    { trackId: "first", playedAt: at(9), seconds: 100 },
    { trackId: "second", playedAt: at(10), seconds: 200 },
  ], tracks), { track: tracks[1], personalized: true });
  assert.deepEqual(musicSuggestion([], tracks), { track: tracks[0], personalized: false });
  assert.deepEqual(musicSuggestion([{ trackId: "missing", playedAt: at(9), seconds: 100 }], tracks),
    { track: tracks[0], personalized: false });
  assert.deepEqual(musicSuggestion([{ trackId: "third", playedAt: "invalid", seconds: 100 }], tracks),
    { track: tracks[0], personalized: false });
  assert.equal(musicSuggestion(records, []), null);
  assert.equal(JSON.stringify(records), snapshot);
});

test("音乐回顾按日周月年过滤并生成播放次数与时长排行", () => {
  const { musicListeningSummary } = require("./model.js");
  const anchor = new Date(2026, 9, 30, 12);
  const records = Object.freeze([
    Object.freeze({ trackId: "sunny", playedAt: new Date(2026, 9, 30, 8).toISOString(), seconds: 100 }),
    Object.freeze({ trackId: "sunny", playedAt: new Date(2026, 9, 30, 9).toISOString(), seconds: 120 }),
    Object.freeze({ trackId: "if", playedAt: new Date(2026, 9, 29, 20).toISOString(), seconds: 274 }),
    Object.freeze({ trackId: "lucky", playedAt: new Date(2026, 8, 30, 20).toISOString(), seconds: 266 }),
    Object.freeze({ trackId: "special", playedAt: new Date(2025, 9, 30, 20).toISOString(), seconds: 259 }),
  ]);
  const snapshot = JSON.stringify(records);
  assert.deepEqual(musicListeningSummary(records, "day", anchor), {
    plays: 2, seconds: 220, activeDays: 1, averageSeconds: 220,
    ranking: [{ ...require("./model.js").MUSIC_TRACKS[0], plays: 2, seconds: 220, lastPlayedAt: records[1].playedAt }],
  });
  assert.equal(musicListeningSummary(records, "week", anchor).ranking[0].title, "晴天");
  assert.equal(musicListeningSummary(records, "month", anchor).plays, 3);
  assert.equal(musicListeningSummary(records, "year", anchor).plays, 4);
  assert.deepEqual(musicListeningSummary(records, "year", new Date(2024, 0, 1)), { plays: 0, seconds: 0, activeDays: 0, averageSeconds: 0, ranking: [] });
  assert.equal(JSON.stringify(records), snapshot);
});

test("音乐次数相同时按时长与歌名稳定排序，示例每天独立且不写入未来", () => {
  const { initialMusicListens, musicListeningSummary } = require("./model.js");
  const anchor = new Date(2026, 9, 30, 12);
  const records = [
    { trackId: "lucky", playedAt: new Date(2026, 9, 30, 8).toISOString(), seconds: 100 },
    { trackId: "if", playedAt: new Date(2026, 9, 30, 9).toISOString(), seconds: 100 },
  ];
  assert.deepEqual(musicListeningSummary(records, "day", anchor).ranking.map(track => track.id), ["if", "lucky"]);
  const now = new Date();
  const listens = initialMusicListens(now);
  assert.equal(listens.length, initialMusicListens(now).length);
  assert.equal(new Set(listens.map(record => record.id)).size, listens.length);
  assert.equal(listens.filter(record => new Date(record.playedAt) > now).length, 0);
  assert.ok(musicListeningSummary(listens, "day", now).ranking[0].plays > 1);
});

test("音乐趋势与汇总总时长一致，活跃日均和上一期对比口径稳定", () => {
  const { MUSIC_TRACKS, initialMusicListens, musicListeningSummary, musicListeningTrend, compareMusicListening } = require("./model.js");
  assert.equal(MUSIC_TRACKS.length, 24);
  const anchor = new Date(2026, 8, 26, 16, 59, 40);
  const records = Object.freeze(initialMusicListens(anchor).map(Object.freeze));
  const snapshot = JSON.stringify(records);
  for (const [period, bins, plays] of [["day", 24, 10], ["week", 7, 32], ["month", 30, 48], ["year", 12, 73]]) {
    const summary = musicListeningSummary(records, period, anchor);
    const trend = musicListeningTrend(records, period, anchor);
    assert.equal(trend.length, bins);
    assert.equal(trend.reduce((total, bin) => total + bin.seconds, 0), summary.seconds);
    assert.equal(summary.plays, plays);
    assert.equal(summary.averageSeconds, Math.round(summary.seconds / summary.activeDays));
  }
  assert.equal(musicListeningSummary(records, "week", anchor).activeDays, 4);
  assert.equal(musicListeningSummary(records, "week", anchor).ranking.length, 24);
  const comparison = compareMusicListening(records, "day", anchor);
  assert.equal(comparison.current, musicListeningSummary(records, "day", anchor).seconds);
  assert.equal(comparison.previous, musicListeningSummary(records, "day", new Date(2026, 8, 25)).seconds);
  assert.equal(comparison.difference, comparison.current - comparison.previous);
  assert.equal(JSON.stringify(records), snapshot);
});

test("周期平移按日周月年整段移动，环比与上一周期对比且不修改输入", () => {
  const { shiftPeriodAnchor, comparePeriods } = require("./model.js");
  const anchor = new Date(2026, 9, 16, 15);
  assert.equal(localDateKey(shiftPeriodAnchor("day", anchor, -1)), "2026-10-15");
  assert.equal(localDateKey(shiftPeriodAnchor("week", anchor, -1)), "2026-10-05");
  assert.equal(localDateKey(shiftPeriodAnchor("month", new Date(2026, 2, 31), -1)), "2026-02-01");
  assert.equal(localDateKey(shiftPeriodAnchor("year", anchor, 1)), "2027-01-01");
  const records = Object.freeze([
    Object.freeze({ endedAt: new Date(2026, 9, 14).toISOString(), durationMinutes: 40, source: "session" }),
    Object.freeze({ endedAt: new Date(2026, 9, 8).toISOString(), durationMinutes: 25, source: "sample" }),
  ]);
  assert.deepEqual(comparePeriods(records, { period: "week", anchor }), { current: 40, previous: 25, difference: 15 });
  assert.deepEqual(comparePeriods(records, { period: "week", anchor, includeSamples: false }), { current: 40, previous: 0, difference: 40 });
  assert.deepEqual(comparePeriods(records, { period: "day", anchor }), { current: 0, previous: 0, difference: 0 });
});

const { diaryStreak, validateAssetAccount, validateAssetSnapshot, validateWish, latestBalance, assetSummary, assetMonthComparison, netWorthSeries, netWorthYearSummary, wishProgress,
  initialAssetAccounts, initialAssetSnapshots, initialWishes } = require("./model.js");

test("资产汇总：负债计负，本月变化对比上月月末，上月无数据时百分比为 null", () => {
  const now = new Date(2026, 9, 21, 12);
  const accounts = [{ id: "a", kind: "bank" }, { id: "d", kind: "debt" }];
  const snaps = [
    { accountId: "a", date: "2026-09-10", amount: 10000 }, { accountId: "d", date: "2026-09-12", amount: 2000 },
    { accountId: "a", date: "2026-10-10", amount: 12000 }, { accountId: "a", date: "2026-10-30", amount: 99999 },
  ];
  assert.deepEqual(assetSummary(accounts, snaps, now), { assets: 12000, debts: 2000, net: 10000, monthChange: 2000, monthPct: 0.25 });
  const fresh = assetSummary(accounts, snaps.slice(2, 3), now);
  assert.equal(fresh.monthChange, null);
  assert.equal(fresh.monthPct, null);
  assert.equal(latestBalance(snaps, "a", "2026-09-30"), 10000);
  assert.equal(latestBalance(snaps, "missing", "2026-10-21"), 0);
});

test("所选月份环比使用上一个自然月月末，本月取今天且零基准不计算百分比", () => {
  const now = new Date(2026, 9, 21, 12);
  const accounts = [{ id: "a", kind: "bank" }, { id: "d", kind: "debt" }];
  const snaps = [
    { accountId: "a", date: "2026-08-10", amount: 500 },
    { accountId: "a", date: "2026-09-10", amount: 1000 }, { accountId: "d", date: "2026-09-12", amount: 200 },
    { accountId: "a", date: "2026-10-10", amount: 1200 }, { accountId: "a", date: "2026-10-30", amount: 9999 },
  ];
  assert.deepEqual(assetMonthComparison(accounts, snaps, "2026-10", now), { monthChange: 200, monthPct: 0.25 });
  assert.deepEqual(assetMonthComparison(accounts, snaps, "2026-09", now), { monthChange: 300, monthPct: 0.6 });
  assert.deepEqual(assetMonthComparison(accounts, snaps, "2026-08", now), { monthChange: null, monthPct: null });
  const zeroBase = [{ accountId: "a", date: "2026-09-01", amount: 0 }, { accountId: "a", date: "2026-10-01", amount: 500 }];
  assert.deepEqual(assetMonthComparison(accounts, zeroBase, "2026-10", now), { monthChange: 500, monthPct: null });
  assert.throws(() => assetMonthComparison(accounts, snaps, "2026-11", now), /晚于本月/);
  assert.throws(() => assetMonthComparison(accounts, snaps, "2026-13", now), /有效的统计月份/);
});

test("净值曲线按月末沿用最近快照，附当月备注", () => {
  const now = new Date(2026, 9, 21, 12);
  const accounts = [{ id: "a", kind: "bank" }];
  const snaps = [{ accountId: "a", date: "2026-07-05", amount: 100, note: "" }, { accountId: "a", date: "2026-09-10", amount: 300, note: "发工资" }];
  const single = netWorthSeries(accounts, [{ accountId: "a", date: "2026-10-05", amount: 123 }], 6, now);
  assert.equal(single.filter(point => point.known).length, 1);
  assert.equal(single.at(-1).net, 123);
  const series = netWorthSeries(accounts, snaps, 4, now);
  assert.deepEqual(series.map(point => [point.month, point.net, point.known]),
    [["2026-07", 100, true], ["2026-08", 100, true], ["2026-09", 300, true], ["2026-10", 300, true]]);
  assert.deepEqual(series[2].notes.map(note => note.note), ["发工资"]);
  assert.equal(netWorthSeries(accounts, snaps, 6, now)[0].known, false);
});

test("年度资产走势按月末计算，不补未来月份，缺少年初基准时年度变化为空", () => {
  const now = new Date(2026, 9, 21, 12);
  const accounts = [{ id: "a", kind: "bank" }, { id: "d", kind: "debt" }];
  const snaps = [{ accountId: "a", date: "2026-03-10", amount: 1000 }, { accountId: "a", date: "2026-10-05", amount: 1500 }, { accountId: "d", date: "2026-10-01", amount: 200 }];
  const year = netWorthYearSummary(accounts, snaps, 2026, now);
  assert.equal(year.points.length, 12);
  assert.equal(year.points[0].known, false);
  assert.equal(year.points[2].net, 1000);
  assert.equal(year.points[9].net, 1300);
  assert.equal(year.points[10].known, false);
  assert.equal(year.yearChange, null);
  const prior = netWorthYearSummary(accounts, [{ accountId: "a", date: "2025-12-31", amount: 800 }, { accountId: "a", date: "2026-01-05", amount: 1000 }, { accountId: "a", date: "2026-10-05", amount: 1500 }, { accountId: "d", date: "2026-10-01", amount: 200 }], 2026, now);
  assert.equal(prior.yearChange, 500);
});

test("心愿进度：全资产汇总排除负债，并随新增账户纳入", () => {
  const now = new Date(2026, 9, 21, 12);
  const accounts = [{ id: "a", kind: "bank" }, { id: "b", kind: "cash" }, { id: "d", kind: "debt" }];
  const snaps = [{ accountId: "a", date: "2026-10-01", amount: 600 }, { accountId: "b", date: "2026-10-02", amount: 400 }, { accountId: "d", date: "2026-10-03", amount: 900 }];
  const wish = { target: 2000, deadline: null, scope: "all", accountId: null };
  assert.equal(wishProgress(wish, snaps, now, accounts).saved, 1000);
  assert.equal(wishProgress(wish, snaps, now, [...accounts, { id: "c", kind: "cash" }]).saved, 1000);
  const withNewAccount = [{ ...accounts[0] }, { ...accounts[1] }, { ...accounts[2] }, { id: "c", kind: "cash" }];
  const withNewSnapshot = [...snaps, { accountId: "c", date: "2026-10-20", amount: 250 }];
  assert.equal(wishProgress(wish, withNewSnapshot, now, withNewAccount).saved, 1250);
});

test("心愿进度：达成、过期与每月还需", () => {
  const now = new Date(2026, 9, 21, 12);
  const snaps = [{ accountId: "t", date: "2026-10-01", amount: 6000 }];
  const wish = { target: 12000, deadline: "2027-01-19", accountId: "t" };
  assert.deepEqual(wishProgress(wish, snaps, now), { saved: 6000, percent: 0.5, remaining: 6000, reached: false, daysLeft: 90, overdue: false, monthlyNeeded: 2000 });
  const done = wishProgress({ ...wish, target: 5000 }, snaps, now);
  assert.equal(done.reached, true);
  assert.equal(done.percent, 1);
  assert.equal(done.monthlyNeeded, null);
  const late = wishProgress({ ...wish, deadline: "2026-10-01" }, snaps, now);
  assert.equal(late.overdue, true);
  assert.equal(late.monthlyNeeded, null);
  assert.equal(wishProgress({ ...wish, deadline: null }, snaps, now).daysLeft, null);
});

test("日记连续天数：今天没写从昨天数，跨月连续，回收站不算", () => {
  const now = new Date(2026, 10, 2, 9);
  const at = (m, d) => ({ occurredAt: new Date(2026, m, d, 20).toISOString(), deletedAt: null });
  assert.equal(diaryStreak([at(10, 1), at(9, 31), at(9, 30), at(9, 28)], now), 3);
  assert.equal(diaryStreak([at(10, 2), at(10, 1)], now), 2);
  assert.equal(diaryStreak([{ ...at(10, 1), deletedAt: "x" }], now), 0);
  assert.equal(diaryStreak(undefined, now), 0);
});

test("资产校验：金额范围与小数位、未来日期、备注长度、心愿必填", () => {
  const now = new Date(2026, 9, 21, 12);
  assert.deepEqual(validateAssetSnapshot({ amount: " 12.5 ", date: "2026-10-21", note: " 发工资 " }, now), { amount: 12.5, date: "2026-10-21", note: "发工资" });
  assert.equal(validateAssetSnapshot({ amount: "0.07", date: "2026-10-01" }, now).amount, 0.07);
  for (const amount of ["", "-1", "1.234", "abc", "10000000001"]) {
    assert.throws(() => validateAssetSnapshot({ amount, date: "2026-10-01" }, now));
  }
  assert.throws(() => validateAssetSnapshot({ amount: 1, date: "2026-10-22" }, now), /晚于今天/);
  assert.throws(() => validateAssetSnapshot({ amount: 1, date: "2026-10-01", note: "字".repeat(41) }, now), /40/);
  assert.throws(() => validateAssetAccount({ name: "", kind: "bank" }));
  assert.throws(() => validateAssetAccount({ name: "x", kind: "gold" }));
  assert.deepEqual(validateWish({ name: " 相机 ", target: "8000", deadline: "", accountId: "a" }), { name: "相机", target: 8000, deadline: null, scope: "account", accountId: "a" });
  assert.deepEqual(validateWish({ name: "旅行", target: "8000", scope: "all" }), { name: "旅行", target: 8000, deadline: null, scope: "all", accountId: null });
  assert.throws(() => validateWish({ name: "相机", target: "0", accountId: "a" }), /大于 0/);
  assert.throws(() => validateWish({ name: "相机", target: "1", accountId: "" }), /账户/);
});

test("资产示例数据相对今天生成，不出现未来快照，心愿指向已有账户", () => {
  for (const now of [new Date(2026, 9, 21, 12), new Date(2026, 2, 1, 8), new Date(2024, 1, 29, 8)]) {
    const accounts = initialAssetAccounts();
    const snaps = initialAssetSnapshots(now);
    const ids = new Set(accounts.map(account => account.id));
    assert.ok(snaps.every(snap => ids.has(snap.accountId) && snap.date <= localDateKey(now)));
    assert.ok(initialWishes(now).every(wish => ids.has(wish.accountId)));
    assert.ok(assetSummary(accounts, snaps, now).net > 0);
  }
});

test("求职辅助入口状态：运行、暂停、停止、空闲共用一套标签与计数", () => {
  const { autoApplyEntry } = require("./model.js");
  const counts = { contacted: 3, resumes: 1, awaiting: 2, limit: 30 };
  assert.deepEqual(autoApplyEntry({ ...counts }), { state: "idle", label: "空闲", summary: "沟通 3/30 · 简历 1/30 · 待回复 2" });
  assert.equal(autoApplyEntry({ ...counts, task: "contact" }).label, "自动沟通中");
  assert.equal(autoApplyEntry({ ...counts, task: "resume" }).label, "自动发简历中");
  assert.equal(autoApplyEntry({ ...counts, task: "resume", paused: true }).state, "paused");
  assert.equal(autoApplyEntry({ ...counts, stopReason: "遇到验证页" }).state, "stopped");
  assert.equal(autoApplyEntry({ ...counts, task: "contact", stopReason: "旧原因" }).state, "running");
});

test("进度看板：自动记录建档并只前进，手动结果不被自动记录覆盖", () => {
  const { upsertJobFromRecord, jobStage, setJobOutcome, validateJobOpportunity, JOB_ASSIST_LIMITS } = require("./model.js");
  const contact = { jobKey: "a|android|20k", company: "示例科技", position: "Android", salary: "20K", day: "2026-10-20", result: "contacted", preset: "北京", at: Date.parse("2026-10-20T02:00:00Z") };
  let jobs = upsertJobFromRecord([], contact, "job-1");
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].source, "auto");
  assert.equal(jobs[0].preset, "北京");
  assert.equal(jobs[0].salary, "20K");
  assert.equal(jobStage(jobs[0]), "contacted");
  jobs = upsertJobFromRecord(jobs, { ...contact, result: "resume-sent", at: contact.at + 1000 }, "job-2");
  assert.equal(jobs.length, 1);
  assert.equal(jobStage(jobs[0]), "resume");
  jobs = upsertJobFromRecord(jobs, { ...contact, at: contact.at + 2000 }, "job-3");
  assert.equal(jobStage(jobs[0]), "resume", "已发简历不退回已沟通");
  jobs = [setJobOutcome(jobs[0], "interview", " 周三电话 ", new Date("2026-10-21T00:00:00Z"))];
  assert.equal(jobStage(jobs[0]), "interview");
  assert.equal(jobs[0].note, "周三电话");
  jobs = upsertJobFromRecord(jobs, { ...contact, result: "resume-sent" }, "job-4");
  assert.equal(jobStage(jobs[0]), "interview", "手动结果优先");
  assert.equal(jobStage(setJobOutcome(jobs[0], null, "")), "resume");
  assert.throws(() => setJobOutcome(jobs[0], "hired", ""), /阶段无效/);
  assert.throws(() => setJobOutcome(jobs[0], "offer", "长".repeat(201)), /备注最多/);
  assert.equal(upsertJobFromRecord(jobs, { ...contact, result: "failed" }, "job-5"), jobs);
  const full = Array.from({ length: JOB_ASSIST_LIMITS.maxJobs }, (_, index) => validateJobOpportunity({ id: `j${index}`, company: `公司${index}`, position: "岗位", createdAt: "2026-10-01T00:00:00.000Z" }));
  assert.equal(upsertJobFromRecord(full, contact, "job-x").length, JOB_ASSIST_LIMITS.maxJobs);
  assert.equal(validateJobOpportunity({ id: "old", company: "旧", position: "旧", createdAt: "2026-10-01T00:00:00.000Z" }).source, "manual");
});

test("筛选方案：保存、同名覆盖、切换只改筛选字段、删除与校验", () => {
  const { defaultAutoApplySettings, saveAutoApplyPreset, applyAutoApplyPreset, deleteAutoApplyPreset, activePresetName, validateAutoApplySettings, simulateAutoApply, AUTO_APPLY_LIMITS } = require("./model.js");
  let settings = { ...defaultAutoApplySettings(), includeKeywords: ["Android"], city: "北京", companyBlacklist: ["外包"], dailyLimit: 5 };
  settings = saveAutoApplyPreset(settings, "Android·北京", "p1");
  assert.equal(activePresetName(settings), "Android·北京");
  settings = saveAutoApplyPreset({ ...settings, includeKeywords: ["Kotlin"], city: "", minSalaryK: 20 }, "Kotlin·远程", "p2");
  assert.equal(settings.presets.length, 2);
  settings = applyAutoApplyPreset(settings, "p1");
  assert.deepEqual(settings.includeKeywords, ["Android"]);
  assert.equal(settings.city, "北京");
  assert.equal(settings.minSalaryK, null);
  assert.deepEqual(settings.companyBlacklist, ["外包"], "黑名单不随方案切换");
  assert.equal(settings.dailyLimit, 5);
  settings = saveAutoApplyPreset({ ...settings, city: "上海" }, " android·北京 ", "p3");
  assert.equal(settings.presets.length, 2, "同名（忽略大小写）覆盖");
  assert.equal(settings.presets[0].city, "上海");
  assert.equal(validateAutoApplySettings(settings).activePresetId, "p1");
  const run = simulateAutoApply([{ position: "Android 开发", company: "示例", salary: "20K", city: "上海" }], settings, [], "2026-10-25", false);
  assert.equal(run.records[0].preset, "Android·北京");
  assert.equal(saveAutoApplyPreset(settings, "  ", "p9").activePresetId, null);
  assert.throws(() => saveAutoApplyPreset(settings, "超".repeat(21), "p9"), /最多 20/);
  const removed = deleteAutoApplyPreset(settings, "p1");
  assert.equal(removed.activePresetId, null);
  assert.equal(removed.city, "上海", "删除方案不改当前筛选");
  assert.throws(() => applyAutoApplyPreset(removed, "p1"), /方案不存在/);
  let many = defaultAutoApplySettings();
  for (let index = 0; index < AUTO_APPLY_LIMITS.maxPresets; index++) many = saveAutoApplyPreset(many, `方案${index}`, `m${index}`);
  assert.throws(() => saveAutoApplyPreset(many, "再来一个", "m99"), /最多保存 10 套/);
  assert.throws(() => validateAutoApplySettings({ ...many, presets: [...many.presets.slice(0, 1), { ...many.presets[0], id: "dup" }] }), /不能重复/);
  assert.throws(() => validateAutoApplySettings({ ...many, activePresetId: "ghost" }), /当前方案不存在/);
});

test("数据复盘：漏斗按职位去重、每日数组含今天、按方案分组", () => {
  const { jobReviewSummary, upsertJobFromRecord, setJobOutcome } = require("./model.js");
  const today = new Date(2026, 9, 25);
  const rec = (key, day, result, preset = "") => ({ jobKey: key, company: key, position: "岗位", salary: "", day, result, preset });
  const records = [
    rec("a", "2026-10-25", "contacted", "北京"), rec("a", "2026-10-25", "resume-sent"),
    rec("b", "2026-10-24", "contacted", "北京"), rec("c", "2026-10-19", "contacted", "远程"),
    rec("d", "2026-10-18", "contacted", "远程"), rec("e", "2026-10-25", "failed"),
  ];
  let jobs = records.reduce((list, item, index) => upsertJobFromRecord(list, item, `j${index}`), []);
  jobs = jobs.map(job => job.company === "a" ? setJobOutcome(job, "offer", "") : job.company === "b" ? setJobOutcome(job, "closed", "") : job);
  const week = jobReviewSummary(records, jobs, today, 7);
  assert.equal(week.days.length, 7);
  assert.equal(week.days[6], "2026-10-25");
  assert.equal(week.days[0], "2026-10-19");
  assert.deepEqual(week.funnel, { contacted: 3, resumes: 1, interviews: 1, offers: 1, closed: 1 });
  assert.deepEqual(week.dailyContacted, [1, 0, 0, 0, 0, 1, 1]);
  assert.deepEqual(week.byPreset, [{ preset: "北京", contacted: 2, resumes: 1 }, { preset: "远程", contacted: 1, resumes: 0 }]);
  assert.equal(jobReviewSummary(records, jobs, today, 30).funnel.contacted, 4);
  assert.equal(jobReviewSummary([], [], today, 30).dailyContacted.length, 30);
});

test("智联：去重、计数与上限按平台分开，投递记为 applied 并按名称选简历", () => {
  const { defaultAutoApplySettings, simulateAutoApply, autoApplyDecision, autoApplyContactedOn, autoApplyLimit, awaitingResume, autoApplyEntry, validateAutoApplySettings, JOB_PLATFORMS } = require("./model.js");
  const day = "2026-10-25";
  const card = { position: "Android 开发", company: "示例科技", salary: "20-30K", city: "上海" };
  const boss = { jobKey: "示例科技|android 开发|20-30k", company: "示例科技", position: "Android 开发", day, result: "contacted" };
  assert.equal(autoApplyDecision(card, defaultAutoApplySettings(), [boss], day, "zhaopin").apply, true);
  assert.equal(autoApplyDecision(card, defaultAutoApplySettings(), [{ ...boss, platform: "zhaopin", result: "applied" }], day, "zhaopin").reason, "已投递过");
  const unavailable = { ...boss, platform: "zhaopin", result: "unavailable" };
  assert.equal(autoApplyDecision(card, defaultAutoApplySettings(), [unavailable], day, "zhaopin").reason, "职位已下线");
  assert.equal(autoApplyContactedOn([unavailable], day, "zhaopin"), 0);
  const settings = { ...defaultAutoApplySettings(), platform: "zhaopin", zhaopinDailyLimit: 1, resumes: [{ id: "a", name: "张三-Android", keywords: ["Android"], isDefault: false }] };
  assert.equal(autoApplyLimit(settings), 1);
  assert.equal(autoApplyLimit(settings, "boss"), 30);
  const run = simulateAutoApply([card, { ...card, company: "演示网络" }], settings, [boss], day, false);
  assert.equal(run.records.length, 1);
  assert.deepEqual([run.records[0].result, run.records[0].platform, run.records[0].note], ["applied", "zhaopin", "简历：张三-Android"]);
  assert.match(run.stopReason, /智联今日上限 1/);
  const all = [boss, ...run.records];
  assert.equal(autoApplyContactedOn(all, day), 1);
  assert.equal(autoApplyContactedOn(all, day, "zhaopin"), 1);
  assert.deepEqual(awaitingResume(all), [boss]);
  assert.equal(autoApplyEntry({ task: "contact", contacted: 1, limit: 1, platform: "zhaopin" }).summary, "智联 · 投递 1/1");
  assert.throws(() => validateAutoApplySettings({ zhaopinDailyLimit: 101 }));
  assert.throws(() => validateAutoApplySettings({ platform: "other" }));
  assert.equal(JOB_PLATFORMS.zhaopin.short, "智联");
});

test("智联投递建档进入已发简历阶段、标注来源，并计入复盘的已发简历", () => {
  const { upsertJobFromRecord, jobStage, jobReviewSummary, JOB_ASSIST_STATUS } = require("./model.js");
  const day = localDateKey(new Date(2026, 9, 25));
  const applied = { jobKey: "k", company: "示例科技", position: "Android 开发", salary: "20K", day, result: "applied", platform: "zhaopin", at: "2026-10-25T04:00:00.000Z" };
  const jobs = upsertJobFromRecord([], applied, "j1");
  assert.equal(jobs[0].platform, "zhaopin");
  assert.equal(jobStage(jobs[0]), "resume");
  // 之后的 BOSS 沟通不会把它退回已沟通。
  assert.equal(upsertJobFromRecord(jobs, { ...applied, result: "contacted", platform: "boss" }, "j2")[0].status, JOB_ASSIST_STATUS.autoApplied);
  const summary = jobReviewSummary([applied, { ...applied, result: "contacted", platform: undefined }], jobs, new Date(2026, 9, 25), 7);
  assert.equal(summary.funnel.contacted, 2);
  assert.equal(summary.funnel.resumes, 1);
});

test("习惯原型：重复规则、单日打卡、七天轨迹与月历使用本地日期", () => {
  const { validateHabit, habitFrequency, isHabitScheduled, habitChecked, setHabitCheckin, habitWeek, habitMonth, habitDaySummary } = require("./model.js");
  const now = new Date(2026, 11, 2, 12);
  const daily = { id: "daily", createdAt: "2026-11-01", ...validateHabit({ title: " 阅读几页书 ", category: "个人成长", frequency: "daily" }) };
  const weekly = { id: "weekly", createdAt: "2026-11-01", ...validateHabit({ title: "散步", category: "生活", frequency: "weekly", weekdays: [2, 0, 2] }) };
  assert.equal(daily.title, "阅读几页书");
  assert.deepEqual(weekly.weekdays, [0, 2]);
  assert.equal(habitFrequency(weekly), "每周一、三");
  assert.throws(() => validateHabit({ title: "", category: "生活", frequency: "daily" }), /习惯名称/);
  assert.throws(() => validateHabit({ title: "散步", category: "生活", frequency: "weekly", weekdays: [] }), /至少/);
  assert.equal(isHabitScheduled(weekly, "2026-12-02"), true);
  assert.equal(isHabitScheduled(weekly, "2026-12-03"), false);
  assert.equal(isHabitScheduled({ ...weekly, createdAt: "2026-12-03" }, "2026-12-02"), false);

  let logs = setHabitCheckin(weekly, [], "2026-12-02", true, now);
  assert.equal(habitChecked(logs, weekly.id, "2026-12-02"), true);
  assert.strictEqual(setHabitCheckin(weekly, logs, "2026-12-02", true, new Date(2026, 11, 2, 13)), logs);
  assert.throws(() => setHabitCheckin(daily, logs, "2026-12-03", true, now), /提前/);
  assert.throws(() => setHabitCheckin(weekly, logs, "2026-12-01", true, now), /没有这个习惯/);
  const week = habitWeek(weekly, logs, now);
  assert.equal(week.length, 7);
  assert.equal(week.at(-1).date, "2026-12-02");
  assert.equal(week.at(-1).done, true);
  assert.equal(week.at(-1).today, true);
  assert.equal(week.at(-2).scheduled, false);

  const month = habitMonth(weekly, logs, "2026-12", now);
  assert.equal(month.cells.length, 35);
  assert.equal(month.cells[0], null);
  assert.equal(month.cells.find(day => day?.date === "2026-12-02").done, true);
  assert.equal(month.completed, 1);
  assert.deepEqual(habitDaySummary([daily, weekly], logs, now), { total: 2, completed: 1 });
  logs = setHabitCheckin(weekly, logs, "2026-12-02", false, now);
  assert.equal(habitChecked(logs, weekly.id, "2026-12-02"), false);
});
