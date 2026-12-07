import mongoose from 'mongoose';
import PrepReport from '../models/PrepReport.js';
import { TRACKS, getTrack } from '../prep/index.js';
import { httpError } from '../utils/httpError.js';

const STATUSES = ['open', 'fixed', 'dismissed'];
const REASONS = ['wrong_answer', 'unclear', 'translation', 'other'];
const MAX_REPORTS = 2000;

/** A bank question as a reviewer needs it: every language it's written in, the correct answer marked. */
const reviewQuestion = (track, questionId) => {
    const q = track?.byId.get(questionId);
    if (!q) return null; // removed from the bank since it was reported
    const unit = track.units.find((u) => u.id === q.unit);
    const skill = unit?.skills.find((s) => s.id === q.skill);
    return {
        id: q.id,
        unit: unit ? { id: unit.id, title: unit.title } : null,
        skill: skill ? { id: skill.id, title: skill.title } : null,
        difficulty: q.difficulty,
        image: q.image || null,
        question: q.question,
        // The first option in the bank is the correct one
        options: q.options.map((option, i) => ({ text: option, correct: i === 0 })),
        explanation: q.explanation,
    };
};

const countBy = (items, key) => items.reduce((out, item) => ({ ...out, [item[key]]: (out[item[key]] || 0) + 1 }), {});

// @desc Question reports grouped by question, most reported first (no reporter details)
// @route GET /api/admin/reports?status=open&track=&reason=
// @access Admin
export const listReports = async (req, res, next) => {
    try {
        const status = req.query.status || 'open';
        if (!STATUSES.includes(status)) throw httpError(400, 'Unknown status');
        const filter = { status };
        if (req.query.track) {
            if (!getTrack(String(req.query.track))) throw httpError(400, 'Unknown track');
            filter.track = String(req.query.track);
        }
        if (req.query.reason) {
            if (!REASONS.includes(req.query.reason)) throw httpError(400, 'Unknown reason');
            filter.reason = req.query.reason;
        }

        const [reports, openByTrack] = await Promise.all([
            PrepReport.find(filter)
                .sort({ updatedAt: -1 })
                .limit(MAX_REPORTS)
                .select('track questionId reason note language status createdAt updatedAt')
                .lean(),
            PrepReport.aggregate([{ $match: { status: 'open' } }, { $group: { _id: '$track', open: { $sum: 1 } } }]),
        ]);

        const groups = new Map();
        for (const report of reports) {
            const key = `${report.track}\u0000${report.questionId}`;
            if (!groups.has(key)) groups.set(key, { track: report.track, questionId: report.questionId, reports: [] });
            groups.get(key).reports.push({
                id: report._id,
                reason: report.reason,
                note: report.note,
                language: report.language,
                status: report.status,
                createdAt: report.createdAt,
                updatedAt: report.updatedAt,
            });
        }
        const questions = [...groups.values()]
            .map((group) => {
                const track = getTrack(group.track);
                return {
                    track: group.track,
                    trackTitle: track?.title || null,
                    questionId: group.questionId,
                    question: reviewQuestion(track, group.questionId),
                    count: group.reports.length,
                    byReason: countBy(group.reports, 'reason'),
                    latestAt: group.reports[0].updatedAt,
                    reports: group.reports,
                };
            })
            .sort((a, b) => b.count - a.count || new Date(b.latestAt) - new Date(a.latestAt));

        const open = new Map(openByTrack.map((row) => [row._id, row.open]));
        res.status(200).json({
            success: true,
            data: {
                questions,
                truncated: reports.length === MAX_REPORTS,
                tracks: Object.values(TRACKS).map((track) => ({ id: track.id, title: track.title, open: open.get(track.id) || 0 })),
            },
        });
    } catch (error) {
        next(error);
    }
};

// @desc Mark every report of a question that has one status (default open) as fixed, dismissed or open again
// @route PUT /api/admin/reports/question  { track, questionId, status, from? }
// @access Admin
export const setQuestionStatus = async (req, res, next) => {
    try {
        const { track, questionId, status, from = 'open' } = req.body || {};
        if (!STATUSES.includes(status) || !STATUSES.includes(from)) throw httpError(400, 'Unknown status');
        if (typeof track !== 'string' || typeof questionId !== 'string') throw httpError(400, 'Choose a question');
        const result = await PrepReport.updateMany({ track, questionId, status: from }, { $set: { status } });
        if (!result.matchedCount) throw httpError(404, 'No reports to update');
        res.status(200).json({ success: true, data: { updated: result.modifiedCount } });
    } catch (error) {
        next(error);
    }
};

// @desc Change one report's status
// @route PUT /api/admin/reports/:id  { status }
// @access Admin
export const setReportStatus = async (req, res, next) => {
    try {
        const { status } = req.body || {};
        if (!STATUSES.includes(status)) throw httpError(400, 'Unknown status');
        if (!mongoose.isValidObjectId(req.params.id)) throw httpError(404, 'Report not found');
        const report = await PrepReport.findByIdAndUpdate(req.params.id, { $set: { status } }, { new: true }).lean();
        if (!report) throw httpError(404, 'Report not found');
        res.status(200).json({ success: true, data: { id: report._id, status: report.status } });
    } catch (error) {
        next(error);
    }
};
