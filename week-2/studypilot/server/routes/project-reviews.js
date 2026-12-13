import { Router } from "express";
import { approveReview, createDraft, createRubric, createSubmission, listReviews, listRubrics, listSubmissions } from "../controllers/project-reviews.js";

const router = Router();
router.route("/rubrics").get(listRubrics).post(createRubric);
router.route("/submissions").get(listSubmissions).post(createSubmission);
router.route("/submissions/:id/reviews").get(listReviews).post(createDraft);
router.patch("/reviews/:id/approve", approveReview);
export default router;
