import { Router } from "express";
import { createProfile, generatePractice, listAnswerReviews, listProfiles, reviewAnswer } from "../controllers/interview.js";

const router = Router();
router.route("/profiles").get(listProfiles).post(createProfile);
router.post("/practice/generate", generatePractice);
router.post("/practice/review", reviewAnswer);
router.get("/profiles/:id/reviews", listAnswerReviews);
export default router;
