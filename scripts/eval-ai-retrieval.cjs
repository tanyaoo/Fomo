'use strict';
// Hand-labelled synthetic notes: no private library access, no fabricated embeddings.
const Core=require('../dist/core.js');
const I=require('../dist/ai-insights.js');
const rows=[
 ['trade','复盘交易：价格刚突破形态边界就急着入场，结果是假突破。应等待结构确认，定义失效位置并控制风险。 #交易'],
 ['trade-a','三角形突破后回到区间，明确失效结构，避免追涨。 #交易/案例'],
 ['trade-b','投资决策不能把漂亮的假设当成证据；先设定什么结果会证明判断错误，再等待确认。 #决策'],
 ['trade-c','开发功能前设立验收条件，测试失败就回退，不靠直觉继续投入。 #开发'],
 ['trade-noise','今天关注交易所上架的新币列表，没有形成交易计划。 #交易'],
 ['write','写文章时我能发现问题，但很难讲清楚一件事。先写真实观察，再用三句话表达核心结论。 #写作'],
 ['write-a','记录一个实际的观察，不马上追求华丽表达，先写清楚观点与依据。 #笔记'],
 ['write-b','文章第一段重复解释太多，删掉套话后读者更容易理解核心问题。 #写作'],
 ['write-c','训练表达能力时每天选一个小问题，先讲给自己听，再整理成完整段落。 #学习'],
 ['write-noise','今天整理公众号文章封面尺寸和素材文件夹。 #写作'],
 ['focus','并行工作太多，受到新鲜感驱动不断切换，深度工作很少。先做完一个可验收的小任务。 #效率'],
 ['focus-a','每天只安排一个关键任务，设置最小可验证成果，不被其他兴趣带走注意力。 #工作'],
 ['focus-b','Fomo 开发切换多个功能造成返工，需要先完成一轮验收再开新任务。 #开发'],
 ['focus-c','新想法可以随手记下来，不必立刻行动，保持当前工作专注。 #笔记'],
 ['focus-noise','设置任务栏图标和效率工具的主题颜色。 #效率'],
 ['memory','长期持续记录的价值在于回看时发现自己原来忽略的重复问题和变化。 #笔记'],
 ['memory-a','定期回顾历史笔记，找出不同时间出现的相同问题，再追问它们为何反复发生。 #反思'],
 ['memory-b','将碎片想法写下来，不急着分类，日后从关联中自然发现主题。 #知识管理'],
 ['memory-c','复盘日记不能只总结当天，需要比较一段时间的变化。 #成长'],
 ['memory-noise','笔记卡片边框和标签图标调整，编辑器增加图片工具。 #笔记'],
 ['risk','每月支出应可控，项目试验不投入新的资金，先获得真实付款验证需求。 #商业'],
 ['risk-a','先用低成本实验确认需求，有第一笔付款再扩大投入。 #实验'],
 ['risk-b','不要为了验证一个未经证实的目标增加现金支出，失败也要可逆。 #决策'],
 ['risk-c','用预期收益减时间和金钱成本，判断是否继续做这项工作。 #学习'],
 ['risk-noise','浏览几个商业课程的产品海报和品牌介绍。 #商业'],
 ['garden','阳台种花：土壤保持透气，控制浇水频率，观察叶片状态。 #生活'],
 ['food','周末尝试用西红柿和鸡蛋做午饭。 #生活'],
 ['photo','拍摄云层照片，晚上尝试调整曝光和颜色。 #摄影'],
 ['book','阅读一本关于城市规划的历史书，整理出版年份。 #阅读'],
 ['travel','计划周末坐地铁去公园散步。 #生活'],
 ['paste','从网页复制混合图文到编辑器时图片没有粘贴成功，文字排版也乱了。要保留原有段落和图片。 #编辑器'],
 ['paste-a','从 Notion 复制富文本，图片丢失；剪贴板 HTML 和图片地址需要正确转换。 #开发'],
 ['paste-b','粘贴内容时保持段落结构，避免破坏用户已有的格式。 #写作'],
 ['paste-c','导入外部图文资料，先验收图片和文字是否完整，再处理显示样式。 #知识管理'],
 ['paste-noise','编辑器主题强调色太绿，字体需要更清晰。 #编辑器'],
 ['rest','晚上连续工作到很晚，第二天注意力下降。睡眠不足时决策容易冲动，应控制工作结束时间。 #生活'],
 ['rest-a','睡得太少，第二天判断力明显变差，特别容易没有耐心。 #反思'],
 ['rest-b','疲劳状态下减少交易决策，不把精力不足时的判断当成可靠计划。 #交易'],
 ['rest-c','每天设定工作截止时间，留出休息恢复的窗口，避免过度消耗。 #效率'],
 ['rest-noise','周末买了一本菜谱，准备尝试简单生活方式。 #生活']
].map(([id,content],i)=>({id,content,deleted:false,images:[],created:new Date(Date.UTC(2026,10,i+1)).toISOString(),updated:new Date(Date.UTC(2026,10,i+1)).toISOString()}));
const cases=[
 {id:'trade',relevant:['trade-a','trade-b','trade-c']},
 {id:'write',relevant:['write-a','write-b','write-c']},
 {id:'focus',relevant:['focus-a','focus-b','focus-c']},
 {id:'memory',relevant:['memory-a','memory-b','memory-c']},
 {id:'risk',relevant:['risk-a','risk-b','risk-c']},
 {id:'paste',relevant:['paste-a','paste-b','paste-c'],holdout:true},
 {id:'rest',relevant:['rest-a','rest-b','rest-c'],holdout:true}
];
function measure(ids,relevant){const hit=ids.filter(id=>relevant.includes(id)).length;return {hit,precision:hit/5,recall:hit/relevant.length};}
function run(){const results=cases.map(c=>{const tag=Core.related(rows,c.id).slice(0,5).map(x=>x.memo.id),hybrid=Core.recommendMemos(rows,c.id,{limit:5,minimum:.12}).map(x=>x.memo.id),current=I.plan(rows,{range:'anchorRelated'},c.id,Date.now()).sources.slice(1,6).map(x=>x.id);return {...c,tag,hybrid,current,tagMetrics:measure(tag,c.relevant),hybridMetrics:measure(hybrid,c.relevant),currentMetrics:measure(current,c.relevant)};});const avg=(field,subset=results)=>subset.reduce((n,x)=>n+x[field].recall,0)/subset.length;console.log(JSON.stringify({cases:results,recallAt5:{tag:avg('tagMetrics'),hybrid:avg('hybridMetrics'),anchor:avg('currentMetrics'),holdout:avg('currentMetrics',results.filter(c=>c.holdout))},notes:'Synthetic human-labelled subset; lexical scoring only, no live embedding/model quality claim.'},null,2));}
if(require.main===module)run();
module.exports={rows,cases,measure};
