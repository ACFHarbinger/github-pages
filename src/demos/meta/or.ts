import type { DemoId, DemoMeta } from '../types';

/**
 * Lane 5 (operations research tools) demo copy shown on `/lab/<id>`. Plain data only (no JSX, no imports of
 * components) so server components can import it. Owned exclusively by that lane.
 */
export const orMeta: Partial<Record<DemoId, DemoMeta>> = {
  // unit routing-knap-sched
  'tsp-vrp': {
    about: [
      'A depot sits at the centre of a 100 × 100 square with seeded random or clustered customers. For the travelling salesman problem (TSP), a tour is first built with nearest neighbour or cheapest insertion, then improved with 2-opt (reverse a segment), Or-opt (move a chain of up to three customers) or simulated annealing with random 2-opt moves.',
      'For the capacitated vehicle routing problem (CVRP), every customer has a demand and every vehicle the same capacity. Clarke-Wright savings merges out-and-back trips in order of the distance they save; the sweep method fills vehicles in angular order around the depot. Each route can then be improved with 2-opt without changing its load.',
      'All instances are toy, seeded data and the heuristics carry no optimality guarantee. 2-opt and Or-opt only accept improving moves, so the length never increases while they run.',
    ],
    howTo: [
      'Pick the problem and the algorithms, then use Next / Back (or the arrow keys, Home and End) to step through the trace. Play animates it unless your system asks for reduced motion.',
      'Click the map, or type x, y and demand and press Add customer, to add customers. New instance draws a fresh seeded instance.',
      'The routes table lists each vehicle’s stops, load and length; the customer table lists every point.',
    ],
    references: [
      { title: 'Croes (1958), A Method for Solving Traveling-Salesman Problems, Operations Research 6(6)', url: 'https://doi.org/10.1287/opre.6.6.791' },
      { title: 'Clarke & Wright (1964), Scheduling of Vehicles from a Central Depot to a Number of Delivery Points, Operations Research 12(4)', url: 'https://doi.org/10.1287/opre.12.4.568' },
      { title: 'Gillett & Miller (1974), A Heuristic Algorithm for the Vehicle-Dispatch Problem, Operations Research 22(2)', url: 'https://doi.org/10.1287/opre.22.2.340' },
      { title: 'Kirkpatrick, Gelatt & Vecchi (1983), Optimization by Simulated Annealing, Science 220(4598)', url: 'https://doi.org/10.1126/science.220.4598.671' },
      { title: 'Toth & Vigo (eds.), Vehicle Routing: Problems, Methods, and Applications, 2nd ed., SIAM (2014)', url: 'https://doi.org/10.1137/1.9781611973594' },
    ],
  },
  'knapsack-dp': {
    about: [
      'The 0/1 knapsack problem picks a subset of items with maximum total value whose total weight fits the capacity W. Dynamic programming fills a table V[i][w], the best value using the first i items with capacity w, using V[i][w] = max(V[i−1][w], V[i−1][w − wᵢ] + vᵢ). The bottom-right cell is the optimum, and walking back up the table recovers the chosen items.',
      'Greedy by value/weight ratio is fast but can miss the optimum. Allowing a fraction of one item gives the fractional (linear-programming) relaxation, whose value is an upper bound on the 0/1 optimum; that bound is what branch and bound uses to prune.',
      'The DP takes O(nW) time: polynomial in the capacity’s value, not in its number of digits (pseudo-polynomial). Items are toy data.',
    ],
    howTo: [
      'Step through the table one cell at a time with Next / Back, the arrow keys, Home and End. The summary shows the recurrence for the current cell; its source cells are marked in the table.',
      'Step to the end to see the backtrack and the chosen items. Edit weights, values and capacity, or draw a seeded random instance.',
    ],
    references: [
      { title: 'Dantzig (1957), Discrete-Variable Extremum Problems, Operations Research 5(2)', url: 'https://doi.org/10.1287/opre.5.2.266' },
      { title: 'Kellerer, Pferschy & Pisinger, Knapsack Problems, Springer (2004)', url: 'https://doi.org/10.1007/978-3-540-24777-7' },
    ],
  },
  'scheduling-gantt': {
    about: [
      'On a single machine, sorting rules are provably optimal for specific objectives: shortest processing time first (SPT) minimizes total completion time, Smith’s weighted rule (WSPT) minimizes total weighted completion time, earliest due date (EDD) minimizes maximum lateness, and the Moore-Hodgson algorithm minimizes the number of late jobs.',
      'With identical parallel machines, longest processing time first (LPT) is only a heuristic for makespan, within a factor 4/3 − 1/(3m) of optimal. In a two-machine flow shop, Johnson’s rule gives a minimum-makespan sequence.',
      'Job data is toy and illustrative. The comparison table shows the same jobs under every single-machine rule so you can see each rule win on its own objective.',
    ],
    howTo: [
      'Choose a rule and a job set. Back / Next (or the arrow keys, Home and End) replay the dispatch one job at a time; Play animates it unless reduced motion is on.',
      'Edit processing times, due dates and weights in the job table. Late jobs get a dashed red outline and a “!” after their label.',
    ],
    references: [
      { title: 'Johnson (1954), Optimal two- and three-stage production schedules with setup times included, Naval Research Logistics Quarterly 1(1)', url: 'https://doi.org/10.1002/nav.3800010110' },
      { title: 'Smith (1956), Various optimizers for single-stage production, Naval Research Logistics Quarterly 3(1–2)', url: 'https://doi.org/10.1002/nav.3800030106' },
      { title: 'Moore (1968), An n Job, One Machine Sequencing Algorithm for Minimizing the Number of Late Jobs, Management Science 15(1)', url: 'https://doi.org/10.1287/mnsc.15.1.102' },
      { title: 'Graham (1969), Bounds on Multiprocessing Timing Anomalies, SIAM Journal on Applied Mathematics 17(2)', url: 'https://doi.org/10.1137/0117039' },
      { title: 'Pinedo, Scheduling: Theory, Algorithms, and Systems, 5th ed., Springer (2016)', url: 'https://doi.org/10.1007/978-3-319-26580-3' },
    ],
  },
  // unit lp-bnb-duality
  'simplex-2d': {
    about: [
      'A linear program with two variables has a feasible region that is a convex polygon, and if it has an optimum, some vertex is optimal. The simplex method starts at a vertex (a basic feasible solution) and pivots to an adjacent vertex whose objective is at least as good, until no reduced cost can improve it.',
      'The tableau below the picture is the algebra behind each move: the entering column has a negative entry in the objective row (z_j − c_j), the minimum-ratio test picks the leaving row so the next point stays feasible, and the pivot element is outlined. Models with ≥ or = rows first run phase 1, which minimizes the sum of artificial variables; the dots it visits may lie outside the region until it reaches feasibility.',
      "Bland's rule (lowest index) provably never cycles; Dantzig's rule (most negative reduced cost) is the classic choice but can cycle on degenerate LPs such as Beale's example. The presets are toy textbook-style models.",
    ],
    howTo: [
      'Pick an example or type a model ("max 3x + 2y", one constraint per line, then "x, y >= 0"). Errors show their line and column.',
      'Step with Next / Back, the arrow keys, Home and End while focus is on the step controls. Play animates the pivots unless your system asks for reduced motion.',
      'Hover or focus a dot for its coordinates. The summary lists every point visited, and the tableau names the entering and leaving variables.',
    ],
    references: [
      { title: 'Dantzig, Linear Programming and Extensions, Princeton University Press (1963)', url: 'https://doi.org/10.1515/9781400884179' },
      { title: 'Bland (1977), New Finite Pivoting Rules for the Simplex Method, Mathematics of Operations Research 2(2)', url: 'https://doi.org/10.1287/moor.2.2.103' },
      { title: 'Beale (1955), Cycling in the Dual Simplex Algorithm, Naval Research Logistics Quarterly 2(4)', url: 'https://doi.org/10.1002/nav.3800020406' },
      { title: 'Bertsimas & Tsitsiklis, Introduction to Linear Optimization, Athena Scientific (1997)', url: 'http://www.athenasc.com/linoptbook.html' },
    ],
  },
  'branch-and-bound': {
    about: [
      'An integer program asks for the best point of the lattice inside the LP feasible region. Branch and bound solves the LP relaxation (integrality dropped); if its optimum is fractional, it splits on the most fractional variable v into two subproblems with x ≤ ⌊v⌋ and x ≥ ⌈v⌉, which removes the fractional point but no integer point.',
      'Each relaxation value bounds every integer solution below that node. A node is pruned when its relaxation is infeasible, when its bound cannot beat the incumbent (best integer solution so far), or when its LP optimum is already integral. The gap between the best open bound and the incumbent shrinks to zero when the search proves optimality.',
      'Depth-first finds incumbents quickly, breadth-first explores level by level, and best bound always expands the most promising node. Every node is solved with the same tableau simplex as the simplex demo. The instances are toy examples.',
    ],
    howTo: [
      'Choose an example and a node-selection rule, then step with Next / Back, the arrow keys, Home and End. Play animates the search unless reduced motion is on.',
      'In the lattice picture, filled dots are feasible integer points, the outlined polygon is the current node’s region, the large dot is its LP optimum and the diamond is the incumbent.',
      'Tree boxes show the node number, its bound and outcome (✂ bound, ✕ infeasible, ★ integer, dashed = open). The node table lists the same information as text.',
    ],
    references: [
      { title: 'Land & Doig (1960), An Automatic Method of Solving Discrete Programming Problems, Econometrica 28(3)', url: 'https://doi.org/10.2307/1910129' },
      { title: 'Dakin (1965), A Tree-Search Algorithm for Mixed Integer Programming Problems, The Computer Journal 8(3)', url: 'https://doi.org/10.1093/comjnl/8.3.250' },
      { title: 'Bertsimas & Tsitsiklis, Introduction to Linear Optimization, Athena Scientific (1997), chapter 11', url: 'http://www.athenasc.com/linoptbook.html' },
    ],
  },
  'duality-explorer': {
    about: [
      'Part (a): every linear program has a dual. For a maximization with ≤ rows, the dual minimizes b·y subject to Aᵀy ≥ c and y ≥ 0. Weak duality says any dual-feasible y bounds the primal; strong duality says the two optima are equal when either exists. The optimal y are the shadow prices: how much the optimum would improve per unit of extra right-hand side. Complementary slackness ties them together: a constraint with slack has a zero price, and a positive variable has a tight dual constraint.',
      'Part (b): for a convex problem min f(x) subject to g(x) ≤ 0, the Lagrangian L(x, λ) = f(x) + λg(x) gives a dual function q(λ) = minₓ L(x, λ) that lower-bounds the optimum for every λ ≥ 0. If some point is strictly feasible (Slater’s condition), the best λ closes the gap and the KKT conditions hold. The “Slater fails” example shows the gap closing only in the limit, with no KKT multiplier.',
      'All examples are small toy problems with exact, closed-form answers.',
    ],
    howTo: [
      'Use the Part menu to switch between the LP view and the Lagrangian view.',
      'LP view: pick an example or edit the primal; the dual, both optima and the complementary-slackness tables update. In the picture, the objective gradient (black) equals the sum of the dual-weighted constraint normals drawn tip to tail.',
      'Lagrangian view: drag the λ slider or use the arrow keys on it, or press “Set λ = λ*”. The KKT checklist and weak/strong duality lines update as you move.',
    ],
    references: [
      { title: 'Boyd & Vandenberghe, Convex Optimization, Cambridge University Press (2004), chapter 5 (free PDF from the authors)', url: 'https://web.stanford.edu/~boyd/cvxbook/' },
      { title: 'Bertsimas & Tsitsiklis, Introduction to Linear Optimization, Athena Scientific (1997), chapter 4', url: 'http://www.athenasc.com/linoptbook.html' },
      { title: 'Kuhn & Tucker (1951), Nonlinear Programming, Proceedings of the Second Berkeley Symposium on Mathematical Statistics and Probability', url: 'https://doi.org/10.1525/9780520411586-036' },
    ],
  },
  'lp-solver-wasm': {
    about: [
      'HiGHS is an open-source solver for linear, mixed-integer and quadratic programs. Here its WebAssembly build (the highs-js package, MIT licence) runs inside your browser: the model never leaves your machine, and nothing is downloaded until you press the solve button (about 4 MB, roughly 1.4 MB compressed, then cached).',
      'Write a model in this site’s simple format (it is translated to CPLEX LP format, which you can inspect) or paste CPLEX LP text directly. For continuous models in the simple format, the answer is cross-checked against the tableau simplex used by the other demos.',
      'Example models are toy data. Solving runs on the page’s main thread, so keep models small.',
    ],
    howTo: [
      'Pick an example or edit the model, then press “Load solver and solve”. Later solves reuse the loaded solver. If the download fails, the button turns into a retry.',
      'Results appear as two tables: variables (value, reduced cost) and constraints (activity, dual value). Two-variable models also get a picture with the solution marked.',
    ],
    references: [
      { title: 'HiGHS: high performance software for linear optimization (official site and documentation)', url: 'https://highs.dev/' },
      { title: 'Huangfu & Hall (2018), Parallelizing the dual revised simplex method, Mathematical Programming Computation 10(1)', url: 'https://doi.org/10.1007/s12532-017-0130-5' },
      { title: 'highs-js: HiGHS compiled to WebAssembly (GitHub)', url: 'https://github.com/lovasoa/highs-js' },
      { title: 'CPLEX LP file format (lp_solve documentation)', url: 'https://web.mit.edu/lpsolve/doc/CPLEX-format.htm' },
    ],
  },
};
