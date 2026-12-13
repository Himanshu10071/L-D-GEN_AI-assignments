import {Router} from "express";
import {listPlans,getPlan,createPlan,updatePlan,deletePlan,previewPlan,confirmPlan} from "../controllers/plans.js";
const router=Router();
router.post("/preview",previewPlan);
router.post("/confirm",confirmPlan);
router.post("/generate",previewPlan);
router.route("/").get(listPlans).post(createPlan);
router.route("/:id").get(getPlan)
.patch(updatePlan)
.delete(deletePlan);
export default router;
