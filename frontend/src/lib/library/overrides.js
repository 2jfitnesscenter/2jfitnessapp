// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// Exercise Library V2 — the 2J layer over the upstream exercise dataset. Versioned in code,
// checked by scripts/check-exercise-library.mjs. Nothing here changes an id, deletes a record or
// touches history: it only adds what the dataset cannot say about itself.
//
// Every decision below has evidence recorded next to it (the dataset's own images and names were
// compared). "Not sure" stays out: a possible duplicate is reported by the audit, not deprecated.

export const LIBRARY_VERSION = 1

/**
 * Real duplicates (class A in docs/EXERCISE_LIBRARY_V2.md): the same exercise filmed twice.
 * deprecated id → preferred id. The deprecated id keeps working everywhere (history, PRs, old
 * routines, imports); it is only hidden from normal search and new selections, and an import
 * that resolves to it is filed under the preferred id instead.
 */
export const DEPRECATED = {
  '1731': '0296', // dumbbell close grip press = close-grip press on a flat bench, other camera
  '0108': '1372', // barbell standing (leg) calf raise, toes elevated, other camera
  '0382': '1654', // dumbbell reverse-grip biceps curl, standing, identical frames
  '1680': '0422', // one-arm curl over an incline bench, other camera
  '2800': '2799', // same seated barbell leg raise, female model
  '2801': '2802', // same captain's-chair twisted leg raise, female model
  '1461': '0043', // barbell full squat (back pov) — a camera angle of 0043
  '1462': '0043', // barbell full squat (side pov)
  '1463': '0739', // sled 45° leg press (side pov)
  '1464': '0739', // sled 45° leg press (back pov)
  '1765': '0437', // dumbbell upright row (back pov)
  '0312': '0313', // identical dataset steps, implement, movement and target: hammer curl v. 2
  '0395': '0396', // identical dataset steps, implement, movement and target: seated lateral raise v. 2
  '2318': '0869', // identical dataset steps, implement, movement and target: lever shoulder press v. 3
  // Quality pass (Entrena con 2J Admin sprint). The remaining "v. N" groups were compared step by
  // step: same name once "v. N" is removed, same implement, same target, and the SAME execution
  // sequence — only the wording of the dataset's instructions differs (no other grip, angle, setup
  // or range). The images are not in the repository, so a pair whose steps differ in any
  // execution detail stays a reviewed variant below instead. The preferred id is the curated or
  // lower-numbered record; none of these twins is used by an official block or routine.
  '0077': '0078', // barbell rear lunge v. 2 — identical five steps, wording of step 1 only
  '0119': '0120', // barbell upright row v. 2 — same grip, width and path (steps 96 % identical)
  '0121': '0120', // barbell upright row v. 3 — same as above
  '0287': '2137', // dumbbell Arnold press v. 2 — steps 100 % identical in content ("end up facing")
  '1657': '0298', // dumbbell cross-body hammer curl v. 2 — same path to the opposite shoulder
  '2136': '0299', // dumbbell Cuban press v. 2 — same press and rotation sequence
  '0360': '0361', // dumbbell one-arm shoulder press v. 2 — same four steps
  '1479': '1299', // lever incline chest press v. 2 — same setup; only "do not lock the elbows" added
  '0309': '0310', // dumbbell front raise v. 2 — same raise to shoulder height (dataset secondary muscle differs)
  '0513': '0514', // jump squat v. 2 — same squat and jump; arm swing mentioned in one only
  '0658': '0659', // wall push-up v. 2 — same stance, hands on the wall at shoulder height
  '2371': '0846', // weighted Russian twist v. 2 — same seated lean and twist
  // Owner cleanup (2026-12-20): every remaining group whose names are identical once the "v. N",
  // camera ("side/back pov") and model ("male/female") labels are removed, with the same implement,
  // is one exercise for a member. Pairs in REVIEWED_VARIANTS stay apart. Preferred = Recommended 2J,
  // then a record with an animation, then the plain (unlabelled) name, then the lower id.
  // None is used by an official block, guided routine or premium program.
  '10818': '9066', // 4 way single leg hop v. 2 → 4 way single leg hop
  '9314': '4937', // 45 degree hip extension glute focused v. 2 → 45 degree hip extension glute focused
  '1465': '5813', // 45 degree hyperextension (arms in front of chest) (side pov) → 45 degree hyperextension (arms in front of chest)
  '6428': '4007', // 90 degree heel touch v. 2 → 90 degree heel touch
  '2395': '0003', // air bike v. 2 → air bike
  '4714': '3948', // air squat (version 2) → air squat
  '4715': '4702', // alternating superman v. 2 → alternating superman
  '4515': '1405', // back pec stretch v. 2 → back pec stretch
  '4719': '4205', // band assisted dip (version 2) → band assisted dip
  '0893': '3971', // band bent over rear lateral raise v. 3 → band bent over rear lateral raise
  '6486': '3971', // band bent over rear lateral raise v. 2 → band bent over rear lateral raise
  '4698': '0892', // band bent over row v. 3 → band bent over row v. 2
  '4357': '4063', // band biceps curl v. 2 → band biceps curl
  '0973': '0894', // band calf raise v. 2 → band calf raise
  '1505': '0894', // band calf raise v. 3 → band calf raise
  '4720': '4080', // band kneeling crunch v. 2 → band kneeling crunch
  '1508': '0907', // band lateral raise v. 2 → band lateral raise
  '3023': '0984', // band lying hip internal rotation v. 2 → band lying hip internal rotation
  '4148': '4147', // band narrow grip high row v. 2 → band narrow grip high row
  '4141': '4140', // band overhead single arm triceps extension v. 2 → band overhead single arm triceps extension
  '4139': '3939', // band overhead triceps extension v. 2 → band overhead triceps extension
  '4359': '3939', // band overhead triceps extension v. 3 → band overhead triceps extension
  '4694': '3939', // band overhead triceps extension v. 4 → band overhead triceps extension
  '4697': '3779', // band skier v. 2 → band skier
  '4679': '4135', // band split squat v. 2 → band split squat
  '4683': '1004', // band squat v. 2 → band squat
  '5608': '3780', // band standing chest press v. 2 → band standing chest press
  '4905': '4849', // banded glute ham raise v. 3 → banded glute ham raise v. 2
  '6813': '0025', // barbell bench press (side pov) → barbell bench press
  '7565': '1316', // barbell bent arm pullover v. 2 → barbell bent arm pullover
  '5190': '5122', // barbell clean and jerk v. 2 → barbell clean and jerk
  '0967': '0032', // barbell deadlift (front pov) → barbell deadlift
  '6692': '0032', // barbell deadlift (side pov) → barbell deadlift
  '4382': '3399', // barbell front rack lunge v. 2 → barbell front rack lunge
  '5633': '0063', // barbell narrow stance squat v. 2 → barbell narrow stance squat
  '4339': '0073', // barbell pullover v. 2 → barbell pullover
  '2809': '2810', // barbell split squat v. 3 → barbell split squat v. 2
  '3030': '2810', // barbell split squat → barbell split squat v. 2
  '2797': '2798', // barbell squat jump step rear lunge v. 2 → barbell squat jump step rear lunge
  '4352': '1399', // bench dip on floor v. 2 → bench dip on floor
  '3141': '1241', // bird dog v. 2 → bird dog
  '4703': '4499', // bodyweight full squat with overhead press (version 2) → bodyweight full squat with overhead press
  '4369': '2922', // bodyweight standing biceps curl v. 2 → bodyweight standing biceps curl
  '11256': '0151', // cable bench press v. 3 → cable bench press
  '2515': '0162', // cable front raise v. 2 → cable front raise
  '3354': '3349', // cable front squat v. 2 → cable front squat
  '4356': '1202', // cable horizontal pallof press v. 2 → cable horizontal pallof press
  '11264': '0169', // cable incline bench press v. 3 → cable incline bench press
  '1068': '0860', // cable kickback v. 3 → cable kickback
  '11270': '0175', // cable kneeling crunch v. 3 → cable kneeling crunch
  '5741': '0175', // cable kneeling crunch v. 2 → cable kneeling crunch
  '1859': '0176', // cable kneeling triceps extension v. 2 → cable kneeling triceps extension
  '11255': '3350', // cable lateral lunge v. 3 → cable lateral lunge
  '3355': '3350', // cable lateral lunge v. 2 → cable lateral lunge
  '2396': '1634', // cable lying biceps curl v. 2 → cable lying bicep curl
  '11273': '0185', // cable lying fly v. 3 → cable lying fly
  '0187': '0186', // cable lying triceps extension → cable lying triceps extension v. 2
  '5657': '0222', // cable side bend v. 2 → cable side bend
  '6367': '0224', // cable standing back wrist curl v. 2 → cable standing back wrist curl
  '11250': '0227', // cable standing fly v. 3 → cable standing fly
  '0880': '0228', // cable standing hip extension v. 2 → cable standing hip extension
  '11259': '0228', // cable standing hip extension v. 3 → cable standing hip extension
  '11265': '8191', // cable standing hip flexion v. 3 → cable standing hip flexion
  '8900': '8880', // cable standing jab v. 2 → cable standing jab
  '1067': '0238', // cable straight arm pulldown v. 3 → cable straight arm pulldown
  '6036': '0238', // cable straight arm pulldown v. 2 → cable straight arm pulldown
  '4355': '0241', // cable triceps pushdown (v bar) v. 2 → cable triceps pushdown (v-bar)
  '1069': '0243', // cable twist v. 3 → cable twist
  '5118': '0243', // cable twist v. 2 → cable twist
  '1208': '0862', // cable twist (up down) v. 2 → cable twist (up-down)
  '2544': '1325', // cable wide grip rear pulldown behind neck v. 2 → cable wide grip rear pulldown behind neck
  '11452': '4510', // calves stretch v. 2 → calves stretch
  '2106': '1051', // cat stretch v. 2 → cat stretch
  '0943': '0944', // chair pose utkatasana v. 2 → chair pose utkatasana
  '4278': '0257', // circles knee stretch v. 2 → circles knee stretch
  '0275': '0274', // crunch floor v. 2 → crunch floor
  '1243': '0276', // dead bug v. 2 → dead bug
  '7839': '0276', // dead bug v. 3 → dead bug
  '5515': '0282', // decline sit up v. 3 → decline sit-up
  '1196': '0285', // dumbbell alternate biceps curl v. 2 → dumbbell alternate biceps curl
  '3075': '0296', // dumbbell close grip press v. 2 → dumbbell close-grip press
  '4732': '4562', // dumbbell cossack squat v. 2 → dumbbell cossack squats
  '8664': '0881', // dumbbell curtsey lunge v. 2 → dumbbell curtsey lunge
  '5119': '0300', // dumbbell deadlift v. 2 → dumbbell deadlift
  '3428': '0310', // dumbbell front raise v. 3 → dumbbell front raise
  '4751': '3335', // dumbbell glute bridge v. 2 → dumbbell glute bridge
  '5028': '3691', // dumbbell goblet split squat v. 2 → dumbbell goblet split squat
  '2485': '0313', // dumbbell hammer curl v. 3 → dumbbell hammer curl
  '5754': '4742', // dumbbell hip thrust v. 2 → dumbbell hip thrust
  '10977': '7328', // dumbbell hyperextension v. 2 → dumbbell hyperextension
  '3764': '0315', // dumbbell incline biceps curl v. 2 → dumbbell incline biceps curl
  '4743': '0315', // dumbbell incline biceps curl v. 3 → dumbbell incline biceps curl
  '3341': '0336', // dumbbell lunge v. 2 → dumbbell lunge
  '1177': '0340', // dumbbell lying hammer press v. 2 → dumbbell lying hammer press
  '1048': '0345', // dumbbell lying one arm rear lateral raise v. 2 → dumbbell lying one arm rear lateral raise
  '2589': '0351', // dumbbell lying triceps extension v. 2 → dumbbell lying triceps extension
  '6806': '6800', // dumbbell military press russian twist with legs floor off v. 2 → dumbbell military press russian twist with legs floor off
  '2690': '0355', // dumbbell one arm lateral raise v. 2 → dumbbell one arm lateral raise
  '4239': '0359', // dumbbell one arm reverse fly (with support) v. 2 → dumbbell one arm reverse fly (with support)
  '2381': '0361', // dumbbell one arm shoulder press v. 3 → dumbbell one arm shoulder press
  '5330': '0375', // dumbbell pullover v. 2 → dumbbell pullover
  '3083': '0391', // dumbbell seated curl v. 2 → dumbbell seated curl
  '2189': '2188', // dumbbells seated triceps extension → dumbbell seated triceps extension
  '7892': '2188', // dumbbell seated triceps extension v. 2 → dumbbell seated triceps extension
  '4335': '0407', // dumbbell side bend v. 2 → dumbbell side bend
  '3448': '1215', // dumbbell side lunge v. 3 → dumbbell side lunge
  '3973': '0409', // dumbbell single leg calf raise v. 2 → dumbbell single leg calf raise
  '2806': '2805', // dumbbell single leg deadlift with stepbox support v. 2 → dumbbell single leg deadlift with stepbox support
  '8075': '4755', // dumbbell single leg hip thrust v. 2 → dumbbell single leg hip thrust
  '3767': '0411', // dumbbell single leg squat v. 2 → dumbbell single leg squat
  '1555': '0413', // dumbbell squat v. 2 → dumbbell squat
  '1228': '2321', // dumbbell standing inner biceps curl → dumbbell standing inner biceps curl v. 2
  '7235': '7234', // dumbbell standing scapular external rotation (front pov) → dumbbell standing scapular external rotation
  '3713': '1178', // dumbbell standing single leg calf raise v. 2 → dumbbell standing single leg calf raise
  '4986': '0431', // dumbbell step up v. 2 → dumbbell step-up
  '3340': '0432', // dumbbell stiff leg deadlift v. 2 → dumbbell stiff leg deadlift
  '3894': '0432', // dumbbell stiff leg deadlift v. 3 → dumbbell stiff leg deadlift
  '6144': '4248', // dumbbell straight arm crunch v. 2 → dumbbell straight arm crunch
  '2365': '0433', // dumbbells straight arm pullover v. 2 → dumbbell straight arm pullover
  '7113': '0433', // dumbbell straight arm pullover v. 2 → dumbbell straight arm pullover
  '4293': '0434', // dumbbell straight legs deadlift → dumbbell straight leg deadlift
  '2807': '2808', // dumbbell sumo pull through v. 2 → dumbbell sumo pull through
  '2804': '2803', // dumbbell supported squat v. 2 → dumbbell supported squat
  '2969': '2968', // dumbbell thruster v. 2 → dumbbell thruster
  '4250': '3336', // dumbbell v up v. 2 → dumbbell v up
  '4295': '1557', // dumbbell walking lunge → dumbbell walking lunges
  '6890': '5667', // dumbbell z press v. 2 → dumbbell z press
  '5121': '2323', // dumbbell sumo squat → dumbbells sumo squat
  '5009': '4760', // elevated standing calf raise v. 2 → elevated standing calf raise
  '2844': '2394', // floor hyperextension v. 2 → floor hyperextension
  '7217': '3225', // floor t raise v. 2 → floor t raise
  '4456': '3193', // glute ham raise v. 2 → glute-ham raise
  '10904': '8358', // hamstring bridge v. 2 → hamstring bridge
  '4435': '3092', // high knee squat v. 2 → high knee squat
  '0485': '0486', // hip raise bridge v. 2 → hip raise bridge
  '1860': '0489', // hyperextension v. 2 → hyperextension
  '1190': '0495', // incline twisting sit up v. 2 → incline twisting sit-up
  '7619': '0501', // jack burpee v. 2 → jack burpee
  '9609': '3322', // kettlebell deadlift v. 2 → kettlebell deadlift
  '5336': '3574', // kettlebell forward lunge v. 2 → kettlebell forward lunge
  '6425': '4817', // kettlebell good morning v. 2 → kettlebell good morning
  '8366': '10192', // kettlebell side swing v. 2 → kettlebell side swing
  '4440': '4400', // kettlebell step up v. 2 → kettlebell step up
  '4403': '4046', // kettlebells sumo deadlift → kettlebell sumo deadlift
  '5073': '4089', // kettlebell sumo squat v. 2 → kettlebell sumo squat
  '7751': '7563', // kettlebell swing clean grip front squat v. 2 → kettlebell swing clean grip front squat
  '0556': '5810', // kicks leg bent v. 2 → kicks leg bent
  '5636': '3525', // landmine kneeling one arm shoulder press v. 2 → landmine kneeling one arm shoulder press
  '5034': '4038', // landmine one arm bent over row v. 2 → landmine one arm bent over row
  '4040': '3919', // landmine rear lunge v. 2 → landmine rear lunge
  '4247': '4113', // landmine romanian deadlift v. 2 → landmine romanian deadlift
  '2266': '0573', // lever back extension v. 2 → lever back extension
  '2277': '1455', // lever chest press v. 4 → lever chest press v. 2
  '2278': '1300', // lever decline chest press v. 2 → lever decline chest press
  '2663': '2662', // lever high row (plate loaded) v. 3 → lever high row (plate loaded) v. 2
  '2743': '2146', // lever hip thrust v. 2 → lever hip thrust
  '3343': '0584', // lever lateral raise v. 2 → lever lateral raise
  '2314': '2276', // lever lying crunch v. 2 → lever lying crunch
  '2660': '1872', // lever preacher curl (plate loaded) v. 2 → lever preacher curl (plate loaded)
  '7176': '2335', // lever seated calf press v. 2 → lever seated calf press
  '1869': '0597', // lever seated hip abduction v. 2 → lever seated hip abduction
  '1867': '0598', // lever seated hip adduction v. 2 → lever seated hip adduction
  '7108': '3386', // lever seated leg extension v. 3 → lever seated leg extension v. 2
  '3385': '2267', // lever seated leg press v. 2 → lever seated leg press
  '2265': '1350', // lever seated row v. 2 → lever seated row
  '1033': '0607', // lever triceps extension v. 2 → lever triceps extension
  '2198': '0607', // lever triceps extension v. 3 → lever triceps extension
  '4018': '3393', // lying leg hip raise on floor v. 2 → lying leg hip raise on floor
  '4808': '1163', // lying leg raise v. 2 → lying leg raise
  '4975': '1163', // lying leg raise v. 3 → lying leg raise
  '4253': '3422', // medicine ball crunch v. 2 → medicine ball crunch
  '5213': '0630', // mountain climber v. 2 → mountain climber
  '3383': '2831', // pike push up (on bench) v. 2 → pike push up (on bench)
  '11717': '1306', // plyo push up v. 2 → plyo push up
  '5193': '2906', // power sled rear drag v. 2 → power sled rear drag
  '2903': '2830', // power sled rear lunge v. 2 → power sled rear lunge
  '4859': '0664', // push up to side plank v. 2 → push-up to side plank
  '7212': '2420', // resistance band air bike v. 2 → resistance band air bike
  '10903': '10660', // resistance band assisted single arm pull up v. 2 → resistance band assisted single arm pull up
  '2555': '2154', // resistance band glute bridge v. 2 → resistance band glute bridge
  '8364': '5205', // resistance band overhead shoulder press v. 2 → resistance band overhead shoulder press
  '7204': '6798', // resistance band standing balance glute kickback v. 2 → resistance band standing balance glute kickback
  '4019': '0872', // reverse crunch v. 2 → reverse crunch
  '4778': '0872', // reverse crunch v. 3 → reverse crunch
  '4980': '4779', // reverse flutter kick on floor (hand under head) v. 2 → reverse flutter kick on floor (hand under head)
  '4934': '0867', // reverse plank v. 2 → reverse plank
  '4912': '4819', // ring leg curl v. 2 → ring leg curl
  '4486': '4485', // roll ball infraspinatus v. 2 → roll ball infraspinatus
  '4474': '4473', // roll ball piriformis v. 2 → roll ball piriformis
  '4488': '4487', // roll ball scapula levator v. 2 → roll ball scapula levator
  '6768': '6767', // roll ball side lying scalene muscles activation (side pov) → roll ball side lying scalene muscles activation
  '4492': '4491', // roll ball trapezius lower v. 2 → roll ball trapezius lower
  '11015': '0688', // scapular pull up v. 2 → scapular pull-up
  '4928': '1390', // seated calf stretch v. 2 → seated calf stretch (male)
  '4554': '1424', // seated glute stretch v. 2 → seated glute stretch
  '7562': '2100', // seated quadriceps stretch v. 2 → seated quadriceps stretch
  '10919': '10910', // seated single leg foot side to side v. 2 → seated single leg foot side to side
  '10538': '10537', // seated single leg knee extension v. 2 → seated single leg knee extension
  '10918': '10912', // seated single leg squeezing toes v. 2 → seated single leg squeezing toes
  '10917': '10535', // seated single leg tibialis press v. 2 → seated single leg tibialis press
  '0706': '0705', // side bridge → side bridge v. 2
  '0707': '0708', // side crunch v. 2 → side crunch
  '4812': '0708', // side crunch v. 3 → side crunch
  '8971': '0711', // side lunge stretch v. 2 → side lunge stretch
  '0714': '0715', // side plank v. 2 → side plank
  '4811': '0715', // side plank v. 3 → side plank
  '8916': '5153', // side to side hop v. 2 → side to side hop
  '11794': '11791', // single arm fingers press with ball v. 2 → single arm fingers press with ball
  '4792': '2071', // single leg hip thrust v. 2 → single leg hip thrusts
  '3711': '0733', // single leg step up v. 2 → single leg step up
  '2872': '4309', // single leg stretch (bent knee) v. 2 → single leg stretch (bent knee)
  '0736': '0735', // sit up → sit-up v. 2
  '6914': '6913', // sitting scapular adduction v. 2 → sitting scapular adduction
  '4831': '3497', // sliding floor pulldown on towel v. 2 → sliding floor pulldown on towel
  '3742': '3395', // sliding leg curl on floor with towel v. 2 → sliding leg curl on floor with towel
  '2671': '0761', // smith narrow row v. 2 → smith narrow row
  '2873': '4315', // spine stretch forward v. 2 → spine stretch forward
  '2868': '2329', // spine twist v. 2 → spine twist
  '0781': '2368', // split squat → split squats
  '2752': '2368', // split squat v. 2 → split squats
  '7556': '0785', // squat jack → squat jacks
  '7233': '7232', // standing scapular rotation (front pov) → standing scapular rotation
  '4810': '3253', // standing side bend v. 2 → standing side bend
  '4322': '3997', // standing side bend (bent arm) v. 2 → standing side bend (bent arm)
  '2279': '2138', // stationary bike run v. 4 → stationary bike run v. 3
  '1104': '5876', // suspension triceps extension v. 2 → suspension triceps extension
  '3227': '3433', // swimmer kicks → swimmer kicks v. 2 (male)
  '5130': '0815', // triceps dip floor v. 2 → triceps dips floor
  '3623': '0826', // vertical leg raise (on parallel bars) v. 3 → vertical leg raise (on parallel bars)
  '5477': '0826', // vertical leg raise (on parallel bars) v. 2 → vertical leg raise (on parallel bars)
  '4252': '0832', // weighted crunch v. 2 → weighted crunch
  '10877': '10871', // weighted plate crunch (hands overhead) v. 2 → weighted plate crunch (hands overhead)
  '5483': '4155', // weighted seated calf raise v. 2 → weighted seated calf raise
}

/**
 * Recommended 2J = the curated catalogue (lib/protocol/catalog.js — what the official blocks are
 * built from) plus this controlled extension: common gym staples with a correct name, a clear
 * movement and a real image. Kept short on purpose; the master library stays one tap away.
 */
export const EXTRA_RECOMMENDED = [
  '0576', // plate-loaded chest press (the weight-stack one, 0577, is curated)
  '0033', '0301', // decline bench press — barbell, dumbbells
  '0770', // Smith machine squat
  '0117', // sumo deadlift
  '0095', // barbell shrug
  '0162', // cable front raise
  '0673', '0818', // machine lat pulldown (reverse grip), parallel-grip pulldown
  '0979', // band Pallof press
  '0226', // cable standing crunch
  '0684', '3666', '2138', '2141', '2331', '2311', '0798', // cardio machines used in 2J sessions
  '2142', // SkiErg: in the gym's equipment list, used by the SkiErg intervals
  '0128', // battling ropes: clear conditioning intervals
  '0500', // isometric wipers: clear core rotation
  '1362', // sphinx: simple floor mobility
]

/** Movement where the dataset's body part / target is misleading (ergometers filed under chest/arms). */
export const MOVEMENT_OVERRIDE = {
  // Duplicates deprecated on 2026-12-20 take their preferred twin's movement (the dataset filed the
  // twins under different patterns).
  '1067': 'pullover', '6036': 'pullover', '1068': 'elbow_extension', '2752': 'lunge', '0781': 'lunge',
  '2868': 'mobility', '3227': 'core_anti_extension', '4456': 'knee_flexion', '7619': 'conditioning',
  '8916': 'calf_raise', '10818': 'calf_raise',
  '2139': 'cardio', '2142': 'cardio',
  '1408': 'hip_thrust', // band hip lift: steps describe a glute bridge
  '0128': 'conditioning', '2271': 'conditioning', '3552': 'conditioning', '1354': 'conditioning', '2459': 'conditioning',
  '1017': 'rear_delt', '0191': 'rear_delt', '3542': 'rear_delt', '3541': 'rear_delt', '0341': 'rear_delt',
  '0050': 'front_raise', '0759': 'front_raise',
  '0325': 'vertical_push', '0328': 'vertical_push', // incline 'raise' instructions actually press overhead
  '0332': 'lateral_raise', '0408': 'lateral_raise', '0844': 'lateral_raise',
  '0863': 'shoulder_rotation', '0339': 'knee_flexion', '0628': 'hip_abduction', '0624': 'squat',
  '0466': 'vertical_pull', '0680': 'vertical_pull',
  '1418': 'mobility', '1582': 'mobility', '1587': 'mobility', '2203': 'mobility', '2209': 'mobility', '1362': 'mobility', '1364': 'mobility', '1366': 'mobility',
  '0500': 'core_rotation', '1416': 'core_rotation', '3669': 'core_rotation',
  '1297': 'chest_fly', '0555': 'core_flexion', '0730': 'lunge', '3433': 'core_anti_extension',
  '1302': 'horizontal_push', '1303': 'horizontal_push', '1304': 'horizontal_push', '1305': 'horizontal_push',
  // Quality pass: exercises that had no canonical movement, assigned only where the dataset's own
  // steps (and the Spanish name) agree on the job. Levers and skin-the-cat (skills),
  // the two band hip rotations (steps contradict the name), balance board, "around the world",
  // "elevator", "London bridge", "pirate", "breeding", the exercise-ball arm lift and the assisted
  // prone hamstring (steps describe a curl, the name a stretch) stay unclassified on purpose.
  '0376': 'lateral_raise',   // "raise your arms out to the sides until parallel to the floor"
  '0415': 'lateral_raise',   // alternating raise "to the side … parallel to the ground"
  '3546': 'vertical_push',   // seated alternating press "up overhead"
  '0720': 'vertical_pull',   // chin-up variant: "bringing your chin towards the bar"
  '1689': 'horizontal_push', // both phases of the steps are push-up repetitions
  '1338': 'mobility',        // "until you feel a stretch in your back muscles"; Spanish name says stretch
  '1355': 'mobility',        // one-arm lat stretch against a wall; Spanish name says stretch
  '1312': 'conditioning',    // medicine-ball push, release, then run to catch it
  '0548': 'olympic',         // explosive hip drive and high pull (a weightlifting pull)
  // Training Quality V2 data pass. The five muscle-ups: target lats, and every set of steps pulls the chest to the bar from a
  // dead hang (the dip-like transition on top is the second phase), so they count as a vertical pull. A hybrid skill, filed by its primary job.
  '0558': 'vertical_pull', '0631': 'vertical_pull', '1401': 'vertical_pull', '3286': 'vertical_pull', '3312': 'vertical_pull',
  // Triceps kickbacks were filed as hip extension (the name rule matched "kickback" first). Target muscle, Spanish name
  // ("patada de tríceps") and steps ("extend your arms straight back, squeezing your triceps") all say elbow extension.
  '0860': 'elbow_extension', '0333': 'elbow_extension', '0354': 'elbow_extension', '0394': 'elbow_extension', '0398': 'elbow_extension',
  '0420': 'elbow_extension', '1728': 'elbow_extension', '1730': 'elbow_extension', '1734': 'elbow_extension', '1739': 'elbow_extension', '1742': 'elbow_extension',
}

/**
 * Search and import aliases — the words members and other apps actually use, Spanish first.
 * Each alias must point to exactly one id (the check fails on an alias shared by two ids).
 * Import matching already has the English vocabulary (lib/import-csv.js ALIAS_EX); these add
 * the Spanish one and the names an exercise had before a 2J correction.
 */
export const ALIASES = {
  '0025': ['press banca', 'press de banca', 'press plano'],
  '0047': ['press inclinado', 'press banca inclinado'],
  '0033': ['press declinado', 'press banca declinado'],
  '0289': ['press con mancuernas', 'press banca con mancuernas'],
  '0043': ['sentadilla', 'sentadilla trasera', 'sentadilla con barra'],
  '0042': ['sentadilla frontal'],
  '1760': ['sentadilla goblet', 'goblet'],
  '0743': ['sentadilla hack', 'hack squat', 'hack'],
  // Gym names for the dataset's own "lever …" machines (checked against each exercise's name and steps)
  '0596': ['pec deck', 'peck deck', 'contractora', 'maquina mariposa'],      // lever seated fly
  '0602': ['pec deck inverso', 'reverse pec deck', 'contractora inversa'],    // lever seated reverse fly
  '2286': ['maquina de gluteo', 'glute machine'],                           // lever hip extension: seated machine, glutes and hamstrings push the footplate back
  '0383': ['pajaros'],                                                        // dumbbell reverse fly
  '0739': ['prensa', 'prensa de piernas', 'prensa 45', 'prensa inclinada', 'sled 45в° leg press'],
  '0738': ['sled 45в° calf press'],
  '0740': ['sled 45в° leg wide press'],
  '0032': ['peso muerto'],
  '0085': ['peso muerto rumano', 'rumano'],
  '0117': ['peso muerto sumo'],
  '0058': ['hip thrust con barra', 'empuje de cadera'],
  '1409': ['puente de gluteos', 'puente de gluteo con barra'],
  '0652': ['dominadas', 'dominada prona'],
  '1326': ['dominadas supinas', 'chin up'],
  '0198': ['jalon', 'jalon al pecho', 'jalon polea', 'lat pulldown'],
  '0027': ['remo con barra'],
  '0292': ['remo con mancuerna', 'remo a una mano'],
  '0861': ['remo en polea', 'remo gironda', 'remo sentado en polea'],
  '1350': ['remo en maquina'],
  '0091': ['press militar'],
  '0405': ['press de hombro con mancuernas'],
  '0334': ['elevaciones laterales', 'laterales'],
  '0294': ['curl de biceps', 'curl con mancuernas'],
  '0031': ['curl con barra'],
  '0313': ['curl martillo'],
  '0201': ['extension de triceps en polea', 'jalon de triceps'],
  '0251': ['fondos', 'fondos en paralelas'],
  '0586': ['curl femoral'],
  '0585': ['extension de cuadriceps', 'extensiones de pierna'],
  '0336': ['zancadas', 'zancada'],
  '1372': ['elevacion de gemelos'],
  '0308': ['aperturas'],
  '0274': ['abdominales', 'crunch'],
  '0095': ['encogimientos'],
  '0684': ['run (equipment)', 'correr en cinta', 'cinta'],
  '3666': ['caminar en cinta', 'cinta inclinada'],
  '2138': ['bici', 'bicicleta', 'bici estatica'],
  '2141': ['eliptica'],
  '2311': ['escaladora', 'stepmill'],
  '0128': ['cuerdas de batalla'],
  '0500': ['limpiaparabrisas isometricos'],
  '1362': ['postura de la esfinge'],
  // Quality pass: words members use for the exercises the guided sessions are built from.
  '0662': ['flexiones', 'flexion de brazos', 'push up', 'lagartijas'],
  '0630': ['escaladores', 'mountain climbers'],
  '1160': ['burpees'],
  '3360': ['bear crawl', 'arrastre del oso'],
  '1471': ['gusano', 'caminata de manos', 'inchworm walkout'],
  '2142': ['skierg', 'esqui ergometro'],
  '1604': ['world greatest stretch', 'zancada con rotacion'],
  '1585': ['zancada del corredor'],
  '0276': ['bicho muerto'],
  '1403': ['estiramiento de cuello'],
  '0716': ['estiramiento de cuello con mano'],
}

export const aliasCountOf = id => (ALIASES[id] || []).length

/**
 * Display-name corrections: typos in the upstream English name. `n` replaces the English name
 * (everywhere the app reads `ex.n`); `es` would replace the Spanish one. The dataset record is
 * never edited. The "(male)/(female)" model label some upstream names end with is removed
 * programmatically (core.js) wherever the shorter name stays unique.
 */
export const NAME_OVERRIDE = {
  '1512': { n: 'all fours quad stretch' },  // "squad" in the dataset
  '1418': { n: 'hug knees to chest' },       // "keens" in the dataset
}

/**
 * Pairs that share a name in the dataset but are different exercises (class B), checked against
 * the dataset's images — kept as separate variants and renamed apart in the data itself.
 * The audit marks them "reviewed" instead of "possible duplicate".
 */
export const REVIEWED_VARIANTS = [
  ['0576', '0577'], // plate-loaded vs weight-stack chest press
  ['0454', '1628'], // spider curl lying on an incline bench vs standing on a stand
  ['0655', '0656'], // push-up hands on the ball vs feet on the ball
  ['0088', '1371'], // seated calf raise flat vs toes elevated
  ['0763', '1394'], // Smith calf raise, bar on back on a step vs bar in front
  ['0746', '0767'], // Smith shrug behind vs in front
  ['0697', '1766'], // nordic curl anchored on a machine vs on a bench (class C: kept, not deprecated)
  ['0098', '0097'], // stationary wide squat vs lateral step into a squat (dataset instructions)
  ['0318', '0317'], // upper arms supported on incline bench vs arms free
  ['1471', '3698'], // hands walk out and back vs travelling with feet towards hands
  ['1452', '3760'], // separate crunch machine setups, only second has secured feet
  // Quality pass — pairs compared step by step whose execution differs in a way the steps state, so
  // they are NOT merged (class B/C: different grip, setup or cue; class D: ambiguous). Kept apart.
  ['0126', '0125'], // barbell wrist curl: rolls the bar to the fingertips vs wrists hanging off the thighs, hands shoulder-width
  ['0305', '0304'], // decline-bench shrug: arms hang vs palms facing and shoulder blades squeezed together
  ['0343', '0342'], // one-arm lying press: palm forward vs palm towards the feet, elbow close to the body
  ['0499', '0497'], // inverted row: free bar or suspension trainer vs bar on a Smith machine, narrower grip
  ['0580', '1439'], // gripless shrug machine: palms inwards vs overhand bars, back against the pad
  ['0592', '1614'], // lever preacher curl: plain pad vs chest-supported seat, wider underhand grip
  ['0603', '0869'], // lever shoulder press: straight up vs "upward and forward" path — possibly another machine
]
