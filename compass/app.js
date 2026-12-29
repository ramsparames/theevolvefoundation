const QUESTIONS = [
  {
    key:"interests",
    text:"What kinds of things naturally pull you in?",
    hint:"Pick up to 4. There is no better answer.",
    max:4,
    options:["Solving problems","Making or building things","Understanding how things work","Creating or expressing myself","Working with people","Helping others","Organising things","Leading or taking charge","Performing or presenting","Learning something new","Sport or physical activity","Exploring how things work in the real world","Something else"]
  },
  {
    key:"absorption",
    text:"Think of something you did recently where you lost track of time. What pulled you in?",
    hint:"Pick what feels closest.",
    max:1,
    options:["Figuring something out","Creating something","The challenge","Learning something new","Working with other people","Helping someone","Having the freedom to do it my way","Seeing a result","Competition","Being curious about how something works","Something else"],
    followup:"What were you doing?"
  },
  {
    key:"strengths",
    text:"What do people tend to come to you for?",
    hint:"Pick up to 3.",
    max:3,
    options:["Explaining things","Solving problems","Listening","Coming up with ideas","Organising","Bringing people together","Taking charge","Making things work","Writing or communicating","Staying calm when things get difficult","Learning quickly","Something else"],
    followup:"Can you think of one example?"
  },
  {
    key:"meaning",
    text:"When you imagine doing something you're proud of, what would you most like it to involve?",
    hint:"Pick up to 3.",
    max:3,
    options:["Solving something that matters","Creating something people can use","Helping or improving someone's life","Working with people","Having independence","Making a visible difference","Learning and becoming better at something","Building something of my own","Being part of something bigger","Having a challenge that keeps me engaged","Being recognised for doing something well","I'm not sure yet"]
  },
  {
    key:"future",
    text:"When you think about your future, what feels important to you?",
    hint:"Pick up to 4. It is completely okay to be unsure.",
    max:4,
    options:["Keep learning","Have interesting problems to solve","Have freedom and independence","Work with good people","Have stability","Build something","Help people","Have variety","Become really good at something","Have opportunities to grow","Have a life beyond work too","I'm genuinely not sure yet"]
  }
];

const KEY = "evolveCompassSlice1";

const STEP2_KEY = "evolveCompassStep2";
const STEP3_KEY = "evolveCompassStep3";
const STEP4_KEY = "evolveCompassStep4";
const STEP5_KEY = "evolveCompassStep5";

const STEP2_QUESTIONS = [
  {
    key:"decision",
    text:"What are you actually trying to decide?",
    hint:"Choose the one that best describes the decision in front of you.",
    max:1,
    options:[
      "Which course or degree should I choose?",
      "Which college should I choose?",
      "Which course and college combination should I choose?",
      "What direction should I explore?",
      "I'm not sure yet"
    ]
  },
  {
    key:"matters",
    text:"What matters most to you in the experience you choose?",
    hint:"Pick up to 5. These are things we will keep coming back to later.",
    max:5,
    options:[
      "Strong learning and teaching",
      "Practical experience",
      "Freedom to explore different subjects",
      "Good people and community",
      "Opportunities outside the classroom",
      "A clear path into work",
      "Flexibility to change direction",
      "Independence",
      "A good balance outside academics",
      "Being close to home",
      "Affordability",
      "I'm still figuring this out"
    ]
  },
  {
    key:"wants",
    text:"What do you most want your choice to give you?",
    hint:"Pick up to 5.",
    max:5,
    options:[
      "Confidence that I chose well",
      "Room to discover what I enjoy",
      "Skills I can actually use",
      "A strong foundation for the future",
      "People I can learn with",
      "Different experiences and opportunities",
      "A chance to build something",
      "A chance to make a difference",
      "A clear route into a career",
      "Freedom to change my mind",
      "A life that feels balanced",
      "I'm not sure yet"
    ]
  },
  {
    key:"note",
    text:"Is there anything else you already know about what you want?",
    hint:"You do not need to have a complete answer. A thought, concern or question is enough.",
    max:1,
    options:[],
    followup:true
  }
];

const PAYMENT_KEY = "evolveCompassPaid";
const INDEX_KEY = "evolveCompassSlice1Index";
const VIEW_KEY = "evolveCompassView";

let savedAnswers = {};

try{
  savedAnswers = JSON.parse(localStorage.getItem(KEY) || "{}");
}catch(e){
  savedAnswers = {};
}

const state = {
  step: "loading",
  index: Number(localStorage.getItem(INDEX_KEY) || 0),
  answers: savedAnswers && typeof savedAnswers === "object" ? savedAnswers : {},
  name: "",
  email: "",
  saveReturnView: "welcome"
};

const views = {
  loading: document.getElementById("loadingView"),
  welcome: document.getElementById("welcomeView"),
  question: document.getElementById("questionView"),
  reflection: document.getElementById("reflectionView"),
  auth: document.getElementById("authView"),
  continue: document.getElementById("continueView"),
  payment: document.getElementById("paymentView"),
  step2: document.getElementById("step2View"),
  step2Summary: document.getElementById("step2SummaryView"),
  step3: document.getElementById("step3View"),
  step3Summary: document.getElementById("step3SummaryView"),
  step4: document.getElementById("step4View"),
  step4Summary: document.getElementById("step4SummaryView"),
  step5: document.getElementById("step5View")
};

function persist(){
  localStorage.setItem(KEY, JSON.stringify(state.answers));
  localStorage.setItem(INDEX_KEY, String(state.index));
  queueCompassAutosave();
}

function show(view){
  Object.values(views).forEach(v=>v.classList.remove("active"));
  views[view].classList.add("active");
  window.scrollTo({top:0,behavior:"instant"});
  state.step=view;
  if(!compassArchiveSelection&&["question","reflection","payment","step2","step2Summary","step3","step3Summary","step4","step4Summary","step5"].includes(view))localStorage.setItem(VIEW_KEY,view);
  queueCompassAutosave();
  if(view==="welcome"){
    const container=document.getElementById("compassWelcomeAccount");
    if(!container.dataset.mounted){container.dataset.mounted="true";compassHistoryPanel(container,{welcome:true});}
  }
  if(view==="payment")updateCheckoutDisclosure();
  if(view==="auth"){
    const input=document.getElementById("nameInput");
    const name=normalizeCompassName(state.answers.__studentName);
    input.value=state.recoverOnly?"":name;input.readOnly=Boolean(name)&&!state.recoverOnly;
    const register=!state.recoverOnly&&state.authPurpose!=="save";
    document.getElementById("authHeading").textContent=state.recoverOnly?"Sign in to My Compass":register?(name?name+", let’s take the next step.":"Continue with Compass"):"Save your Compass progress";
    document.getElementById("authIntro").textContent=state.recoverOnly?"Enter the email you registered with to access your saved assessment and reports.":register?"Enter your email address so you can save your progress and access your personalised Compass report later.":"Enter your email to save your progress. You can recover it later using a secure sign-in link.";
    document.getElementById("authBenefits").hidden=true;
    document.getElementById("authEyebrow").textContent=state.recoverOnly?"MY COMPASS":register?"YOUR COMPASS JOURNEY":"SAVE YOUR COMPASS";
    document.getElementById("authSubmit").textContent=register?"Continue with Compass →":state.recoverOnly?"Send my sign-in link →":"Save and continue →";
    document.getElementById("authStatus").textContent="";
    document.getElementById("saveStudentNameField").classList.toggle("hidden",Boolean(name)||Boolean(state.recoverOnly));
    document.getElementById("emailInput").value=state.recoverOnly?"":state.email||"";
    document.getElementById("compassAdultConsentWrap").hidden=state.recoverOnly;
    document.getElementById("compassAdultConsent").required=!state.recoverOnly;
    document.getElementById("compassAdultConsent").checked=false;
  }
  if(view==="reflection"){
    const name=normalizeCompassName(state.answers.__studentName);
    document.getElementById("reflectionTitle").textContent=name?name+", here’s what Compass is noticing about you.":"A first read of where you are.";
  }
  if(view==="step5")history.replaceState(null,"",location.pathname+"?resume=1");
  else if(view==="welcome"||view==="question")history.replaceState(null,"",location.pathname);
}

function selectedFor(q){
  return Array.isArray(state.answers[q.key]) ? state.answers[q.key] : [];
}

function step2SavedState(){

  try{

    const saved=JSON.parse(
      localStorage.getItem(STEP2_KEY) || "{}"
    );

    if(
      saved &&
      typeof saved === "object" &&
      saved.answers &&
      typeof saved.answers === "object"
    ){

      return {
        index:Number(saved.index)||0,
        answers:saved.answers
      };

    }

  }
  catch(e){}

  return {
    index:0,
    answers:{}
  };

}

let step2State=step2SavedState();


function step3SavedState(){

  try{

    const saved=JSON.parse(
      localStorage.getItem(STEP3_KEY) || "{}"
    );

    if(
      saved &&
      typeof saved==="object"
    ){

      if(
        typeof saved.course==="string" &&
        Array.isArray(saved.colleges)
      ){

        return {
          course:saved.course.trim(),
          colleges:saved.colleges
            .map(value=>String(value||"").trim())
            .filter(Boolean)
            .slice(0,3)
        };

      }

      /*
       * Migrate the old Step 3 structure if a student already
       * has an older Compass saved locally.
       */
      if(Array.isArray(saved.options)){

        const first=saved.options[0] || {};

        return {
          course:String(
            first.course ||
            first.name ||
            ""
          ).trim(),

          colleges:saved.options
            .map(option=>
              String(
                option && option.college || ""
              ).trim()
            )
            .filter(Boolean)
            .slice(0,3)
        };

      }

    }

  }
  catch(e){}

  return {
    course:"",
    colleges:[]
  };

}


let step3State=step3SavedState();


function step4SavedState(){

  try{

    const saved=JSON.parse(
      localStorage.getItem(STEP4_KEY) || "{}"
    );

    if(
      saved &&
      typeof saved === "object" &&
      Array.isArray(saved.options)
    ){

      return {
        options:saved.options
      };

    }

  }
  catch(e){}

  return {
    options:[]
  };

}


let step4State=step4SavedState();


function step5SavedState(){

  try{

    const saved=JSON.parse(
      localStorage.getItem(STEP5_KEY) || "{}"
    );

    if(saved && typeof saved==="object"){
      return saved;
    }

  }
  catch(e){}

  return {
    reviewed:false
  };

}


let step5State=step5SavedState();
let compassArchiveSelection=null;
let compassResearchBusy=false;
let compassAccountStudent="",compassAccountId="",compassAccountRunning=false,compassRestoring=false,compassAutoSaveTimer,compassAutoSaveBusy=false,compassAutoSavePending=false;


function persistStep5(){

  localStorage.setItem(
    STEP5_KEY,
    JSON.stringify(step5State)
  );

}


function persistStep4(){

  localStorage.setItem(
    STEP4_KEY,
    JSON.stringify({
      options:step4State.options
    })
  );

  queueCompassAutosave();
}


function persistStep3(){

  localStorage.setItem(
    STEP3_KEY,
    JSON.stringify({
      course:String(step3State.course||"").trim(),
      colleges:Array.isArray(step3State.colleges)
        ? step3State.colleges
            .map(value=>String(value||"").trim())
            .filter(Boolean)
            .slice(0,3)
        : []
    })
  );

  queueCompassAutosave();
}


function persistStep2(){

  localStorage.setItem(
    STEP2_KEY,
    JSON.stringify({
      index:step2State.index,
      answers:step2State.answers
    })
  );

  queueCompassAutosave();
}

function renderQuestion(){
  const q=QUESTIONS[state.index];

  document.getElementById("sectionLabel").textContent="01 KNOW ME";
  document.getElementById("progressText").textContent=`Question ${state.index+1} of ${QUESTIONS.length}`;
  document.getElementById("progressBar").style.width=`${((state.index+1)/QUESTIONS.length)*100}%`;
  document.getElementById("questionText").textContent=q.text;
  document.getElementById("questionHint").textContent=q.hint;
  const name=normalizeCompassName(state.answers.__studentName);
  document.getElementById("knowMeGreeting").textContent=state.index===0&&name?name+", let’s start with what makes you unique.":"Start with yourself";

  const list=document.getElementById("optionList");
  list.innerHTML="";

  const chosen=selectedFor(q);

  q.options.forEach((label,i)=>{
    const b=document.createElement("button");

    b.type="button";
    b.className="option";

    b.innerHTML=`<span class="option-key">${String.fromCharCode(65+i)}</span><span class="option-text"></span>`;

    b.querySelector(".option-text").textContent=label;

    if(chosen.includes(i)){
      b.classList.add("selected");
    }

    b.addEventListener("click",()=>{
      let current=selectedFor(q).slice();

      if(q.max===1){
        current=[i];
      }
      else if(current.includes(i)){
        current=current.filter(x=>x!==i);
      }
      else if(current.length<q.max){
        current.push(i);
      }
      else{
        current.shift();
        current.push(i);
      }

      state.answers[q.key]=current;
      persist();
      renderQuestion();
    });

    list.appendChild(b);
  });

  const follow=document.getElementById("textFollowup");
  const input=document.getElementById("followupInput");

  if(q.followup){
    follow.classList.remove("hidden");
    document.getElementById("followupLabel").textContent=q.followup;
    input.value=state.answers[q.key+"_example"]||"";
  }
  else{
    follow.classList.add("hidden");
    input.value="";
  }

  document.getElementById("backBtn").hidden=state.index===0;

  document.getElementById("nextBtn").textContent=
    state.index===QUESTIONS.length-1
      ?"See my reflection →"
      :"Next →";

  document.getElementById("questionError").textContent="";
}


/* -------------------------------------------------------
   COMPASS REFLECTION PATTERN LIBRARY
   ------------------------------------------------------- */

const REFLECTION_PATTERNS = {

  energy: [

    {
      id:"figuring",
      signals:[
        "Solving problems",
        "Understanding how things work",
        "Figuring something out",
        "Being curious about how something works"
      ],
      title:"Figuring things out",
      templates:[
        "You seem to enjoy figuring things out. There is something about working through a question and getting to the answer that pulls you in.",
        "You seem to enjoy having something to work out. The process of understanding how something works appears to be part of the fun for you.",
        "A lot of your answers come back to curiosity and problem solving. You seem to enjoy getting stuck into something and working it out."
      ]
    },

    {
      id:"creating",
      signals:[
        "Making or building things",
        "Creating or expressing myself",
        "Creating something",
        "Creating something people can use",
        "Build something",
        "Building something of my own"
      ],
      title:"Creating and making",
      templates:[
        "You seem to enjoy creating things and seeing an idea take shape.",
        "There is a clear interest in making things. It seems to matter to you that an idea can become something real.",
        "You seem to get something out of creating rather than just thinking about an idea."
      ]
    },

    {
      id:"people",
      signals:[
        "Working with people",
        "Helping others",
        "Working with other people",
        "Listening",
        "Bringing people together"
      ],
      title:"People and connection",
      templates:[
        "People seem to be an important part of what draws you in. You seem to enjoy doing things with others rather than always working on your own.",
        "Several of your answers involve people. You seem to get energy from working with others and being useful to them.",
        "You seem to enjoy the human side of things. Working with people, helping and being part of something together all show up in your answers."
      ]
    },

    {
      id:"challenge",
      signals:[
        "The challenge",
        "Competition",
        "Seeing a result",
        "Having a challenge that keeps me engaged",
        "Being recognised for doing something well"
      ],
      title:"Challenge and achievement",
      templates:[
        "You seem to enjoy having something to work towards. A challenge and a visible result both seem to keep you interested.",
        "You seem to like a challenge when there is something meaningful to work towards.",
        "Doing something well seems to matter to you. You appear to enjoy situations where you can stretch yourself and see the result."
      ]
    },

    {
      id:"learning",
      signals:[
        "Learning something new",
        "Being curious about how something works",
        "Exploring how things work in the real world",
        "Keep learning",
        "Have opportunities to grow"
      ],
      title:"Learning and exploring",
      templates:[
        "You seem to enjoy learning simply because there is something new to discover.",
        "Curiosity comes through in several of your answers. You seem to want room to keep learning rather than feel like you have everything figured out.",
        "Learning and exploring seem to be important parts of what keeps you interested."
      ]
    },

    {
      id:"independence",
      signals:[
        "Having the freedom to do it my way",
        "Having independence",
        "Freedom and independence"
      ],
      title:"Freedom to find your own way",
      templates:[
        "Having some freedom to do things your own way seems important to you.",
        "You seem to value having room to make your own choices and find your own way of doing things.",
        "Independence comes through in your answers. You seem to want enough freedom to make the experience your own."
      ]
    }

  ],

  bring: {

    "Explaining things":[
      "People seem to come to you when they need something explained clearly. That is a useful strength to already recognise in yourself.",
      "People seem to trust you to make things easier to understand. Your example gives that strength some real context."
    ],

    "Solving problems":[
      "People seem to rely on you when something needs to be worked out.",
      "You seem to be someone people turn to when there is a problem that needs solving."
    ],

    "Listening":[
      "People seem to feel comfortable coming to you and being heard.",
      "Listening seems to be something you bring to the people around you. That can be more valuable than it sounds."
    ],

    "Coming up with ideas":[
      "People seem to come to you when they need a different idea or another way of looking at something.",
      "You seem to enjoy thinking of possibilities and finding a way forward when the obvious answer is not enough."
    ],

    "Organising":[
      "People seem to trust you to bring some order to things.",
      "You seem to be someone who can take a lot of moving pieces and work out what needs to happen next."
    ],

    "Bringing people together":[
      "You seem to have a knack for bringing people together and getting things moving.",
      "People and collaboration show up in what others seem to come to you for."
    ],

    "Taking charge":[
      "People seem to trust you to step up when something needs to happen.",
      "Taking responsibility seems to be something you are already comfortable with."
    ],

    "Making things work":[
      "People seem to come to you when something needs to actually get done.",
      "You seem to enjoy taking an idea or a problem and working out how to make it work in practice."
    ],

    "Writing or communicating":[
      "People seem to value the way you communicate and put things into words.",
      "You seem to bring clarity when something needs to be explained or communicated well."
    ],

    "Staying calm when things get difficult":[
      "Staying calm when things get difficult seems to be something you bring to a situation.",
      "People may value having you around when things become a little complicated."
    ],

    "Learning quickly":[
      "You seem to pick things up quickly when something catches your interest.",
      "Learning quickly appears to be something you already recognise as a strength."
    ]

  },

  values: [

    {
      id:"learning",
      title:"Learning and growth",
      signals:[
        "Learning and becoming better at something",
        "Keep learning",
        "Have opportunities to grow",
        "Become really good at something"
      ],
      templates:[
        "Learning and growth seem to matter to you. You may want a college experience where there is room to keep getting better at something that interests you.",
        "You seem to want a future where you are still learning and growing rather than simply doing the same thing year after year."
      ]
    },

    {
      id:"independence",
      title:"Independence",
      signals:[
        "Having independence",
        "Freedom and independence"
      ],
      templates:[
        "Having some independence seems important to you. You may want an environment where you have room to make choices and find your own way.",
        "You seem to value having a say in how you spend your time and what you explore."
      ]
    },

    {
      id:"impact",
      title:"Making a difference",
      signals:[
        "Solving something that matters",
        "Helping or improving someone's life",
        "Making a visible difference",
        "Being part of something bigger",
        "Help people"
      ],
      templates:[
        "Doing something that matters to other people seems important to you.",
        "Making a difference appears to be part of what would make your future feel worthwhile."
      ]
    },

    {
      id:"stability",
      title:"Stability",
      signals:[
        "Have stability"
      ],
      templates:[
        "Stability seems to matter to you. That is worth keeping in mind when you start comparing courses and colleges.",
        "Having some sense of security seems important to you. You may want to look beyond the course name and understand what each option could actually offer you."
      ]
    },

    {
      id:"variety",
      title:"Variety",
      signals:[
        "Have variety"
      ],
      templates:[
        "You seem to want variety in your future. Having different things to learn, try and work on may be important to you.",
        "A future that gives you different experiences seems to appeal to you."
      ]
    },

    {
      id:"people",
      title:"The people around you",
      signals:[
        "Work with good people",
        "Working with people",
        "Help people",
        "Helping or improving someone's life"
      ],
      templates:[
        "The people around you seem to matter quite a lot. You may want to pay attention to the kind of community you would be joining, not just the course itself.",
        "You seem to care about who you will learn and work alongside."
      ]
    },

    {
      id:"building",
      title:"Building things",
      signals:[
        "Build something",
        "Building something of my own",
        "Creating something people can use"
      ],
      templates:[
        "Building something seems to matter to you. You may enjoy an environment where you can take an idea and turn it into something real.",
        "You seem to want to create rather than simply consume what is already there."
      ]
    },

    {
      id:"life",
      title:"A life beyond work",
      signals:[
        "Have a life beyond work too"
      ],
      templates:[
        "You seem to care about having a life beyond work as well. That is worth remembering when you think about the kind of future you want.",
        "A good future for you may not be only about what you do. How you want to live seems to matter too."
      ]
    }

  ]

};


const CROSS_PATTERNS = [

  {
    id:"peopleImpact",
    signals:[
      "Working with people",
      "Helping others",
      "Working with other people",
      "Helping or improving someone's life",
      "Making a visible difference",
      "Help people"
    ],
    minMatches:3,
    text:"People show up in several of your answers. It seems that working with others and doing something useful for them may be connected for you."
  },

  {
    id:"creatingResults",
    signals:[
      "Making or building things",
      "Creating or expressing myself",
      "Creating something",
      "Seeing a result",
      "Creating something people can use",
      "Build something",
      "Building something of my own"
    ],
    minMatches:3,
    text:"There is a recurring thread of making things in your answers. You seem to enjoy seeing an idea become something real."
  },

  {
    id:"challengeMastery",
    signals:[
      "The challenge",
      "Competition",
      "Become really good at something",
      "Having a challenge that keeps me engaged",
      "Being recognised for doing something well"
    ],
    minMatches:3,
    text:"Challenge and getting better seem to go together for you. You may enjoy environments where there is something difficult to work towards."
  },

  {
    id:"curiosityLearning",
    signals:[
      "Understanding how things work",
      "Learning something new",
      "Being curious about how things work",
      "Keep learning",
      "Have opportunities to grow"
    ],
    minMatches:3,
    text:"Curiosity and learning come through in several of your answers. You seem to want room to explore rather than feel like you have to know everything from the start."
  },

  {
    id:"independenceVariety",
    signals:[
      "Having independence",
      "Having the freedom to do it my way",
      "Freedom and independence",
      "Have variety"
    ],
    minMatches:2,
    text:"You seem to value both freedom and variety. When you compare colleges, it may be worth finding out how much choice students actually have in what they study and experience."
  },

  {
    id:"peopleCommunication",
    signals:[
      "Working with people",
      "Working with other people",
      "Explaining things",
      "Writing or communicating",
      "Bringing people together"
    ],
    minMatches:3,
    text:"A lot of your answers involve people and communication. You seem to enjoy situations where ideas move between people rather than staying with you alone."
  },

  {
    id:"meaningLearning",
    signals:[
      "Solving something that matters",
      "Helping or improving someone's life",
      "Learning and becoming better at something",
      "Keep learning",
      "Have opportunities to grow"
    ],
    minMatches:3,
    text:"You seem to want both meaning and growth. It may be important for you to find something that keeps you learning while also feeling worthwhile."
  },

  {
    id:"independencePeople",
    signals:[
      "Having independence",
      "Having the freedom to do it my way",
      "Freedom and independence",
      "Working with people",
      "Working with other people"
    ],
    minMatches:2,
    text:"Something interesting comes through in your answers. You seem to value having independence while also wanting people around you. Your ideal environment may need room for both."
  }

];


/* -------------------------------------------------------
   REFLECTION HELPERS
   ------------------------------------------------------- */

function answerLabels(key){
  const question=QUESTIONS.find(item=>item.key===key);

  return (state.answers[key]||[])
    .map(i=>question.options[i])
    .filter(Boolean);
}

function patternMatches(pattern, labels){
  return labels.filter(label=>pattern.signals.includes(label)).length;
}

function chooseTemplate(templates, seed){
  return templates[seed % templates.length];
}


/* -------------------------------------------------------
   BUILD FIRST COMPASS REFLECTION
   ------------------------------------------------------- */

function buildReflection(){

  const interests=answerLabels("interests");
  const absorption=answerLabels("absorption");
  const strengths=answerLabels("strengths");
  const meaning=answerLabels("meaning");
  const future=answerLabels("future");

  const energyLabels=[
    ...interests,
    ...absorption
  ];

  const valueLabels=[
    ...meaning,
    ...future
  ];

  const allLabels=[
    ...interests,
    ...absorption,
    ...strengths,
    ...meaning,
    ...future
  ];


  /* ENERGY */

  const energyRanked=REFLECTION_PATTERNS.energy
    .map(pattern=>({
      ...pattern,
      score:patternMatches(pattern,energyLabels)
    }))
    .filter(pattern=>pattern.score>0)
    .sort((a,b)=>b.score-a.score);

  const primaryEnergy=energyRanked[0];
  const secondaryEnergy=energyRanked[1];

  let energyTitle="What pulls you in";
  let energyText="You seem to be exploring a few different things. That is a useful place to start.";

  if(primaryEnergy){

    energyTitle=primaryEnergy.title;

    const seed=
      primaryEnergy.score+
      interests.length+
      absorption.length;

    energyText=chooseTemplate(
      primaryEnergy.templates,
      seed
    );

    if(
      secondaryEnergy &&
      secondaryEnergy.score===primaryEnergy.score
    ){

      const secondarySentence=
        chooseTemplate(
          secondaryEnergy.templates,
          seed+1
        )
        .split(". ")[0]+".";

      energyText+=" "+secondarySentence;
    }
  }


  /* WHAT THE STUDENT BRINGS */

  const primaryStrength=strengths[0];
  const secondaryStrength=strengths[1];

  let bringTitle="What you seem to bring";
  let bringText="You already have a few things that people seem to value in you. The examples you gave are more useful than any label we could give you.";

  if(
    primaryStrength &&
    REFLECTION_PATTERNS.bring[primaryStrength]
  ){

    bringTitle=primaryStrength;

    const templates=
      REFLECTION_PATTERNS.bring[primaryStrength];

    const example=
      state.answers.strengths_example||"";

    bringText=
      chooseTemplate(
        templates,
        example.length
      );

    if(example){

      bringText+=" Your example gives that strength some real context.";

    }
    else if(
      secondaryStrength &&
      REFLECTION_PATTERNS.bring[secondaryStrength]
    ){

      const secondarySentence=
        chooseTemplate(
          REFLECTION_PATTERNS.bring[secondaryStrength],
          0
        )
        .split(".")[0]
        .toLowerCase();

      bringText+=" "+secondarySentence+".";

    }
  }


  /* WHAT MATTERS */

  const valueRanked=REFLECTION_PATTERNS.values
    .map(pattern=>({
      ...pattern,
      score:patternMatches(pattern,valueLabels)
    }))
    .filter(pattern=>pattern.score>0)
    .sort((a,b)=>b.score-a.score);

  const topValues=valueRanked.slice(0,3);

  const uncertainty=
    meaning.includes("I'm not sure yet") ||
    future.includes("I'm genuinely not sure yet");

  let matterTitle="Still working it out";
  let matterText="You are still working out what matters most to you. That is okay. The next step is to explore rather than force an answer.";

  if(topValues.length){

    matterTitle=
      topValues
        .map(pattern=>pattern.title)
        .join(", ")
        .replace(/, ([^,]*)$/," and $1");

    if(topValues.length===1){

      matterText=
        chooseTemplate(
          topValues[0].templates,
          topValues[0].score
        );

    }
    else{

      const names=
        topValues
          .map(pattern=>pattern.title.toLowerCase());

      let nameText="";

      if(names.length===2){
        nameText=names.join(" and ");
      }
      else{
        nameText=
          names.slice(0,-1).join(", ")+
          " and "+
          names[names.length-1];
      }

      matterText=
        nameText.charAt(0).toUpperCase()+
        nameText.slice(1)+
        " seem to matter to you. These are worth keeping in mind when you start thinking about what you want your college years to give you.";
    }

  }
  else if(uncertainty){

    matterTitle="Still working it out";

    matterText=
      "You are not expected to have this figured out yet. What you do have are a few clues about what catches your attention, and those are worth exploring.";

  }


  /* SOMETHING WORTH NOTICING */

  let noticeText=
    "You do not need to turn these clues into a career decision yet. When you compare colleges, look for experiences that let you test what matters to you.";

  const crossRanked=CROSS_PATTERNS
    .map(pattern=>({
      ...pattern,
      score:patternMatches(pattern,allLabels)
    }))
    .filter(pattern=>pattern.score>=pattern.minMatches)
    .sort((a,b)=>b.score-a.score);

  const peopleSignals=allLabels.some(label=>[
    "Working with people",
    "Working with other people",
    "Helping others",
    "Help people"
  ].includes(label));

  const independenceSignals=allLabels.some(label=>[
    "Having independence",
    "Having the freedom to do it my way",
    "Freedom and independence"
  ].includes(label));

  const independencePeople=
    CROSS_PATTERNS.find(
      pattern=>pattern.id==="independencePeople"
    );

  if(
    peopleSignals &&
    independenceSignals &&
    independencePeople &&
    patternMatches(independencePeople,allLabels)>=2
  ){

    noticeText=independencePeople.text;

  }
  else if(crossRanked.length){

    noticeText=crossRanked[0].text;

  }
  else if(uncertainty){

    noticeText=
      "You are not expected to have all of this figured out yet. You already have some clues about what interests you. The next step is to explore those clues rather than force them into a decision.";

  }


  /* WRITE TO THE PAGE */

  document.getElementById("energyTitle").textContent=
    energyTitle;

  document.getElementById("energyCopy").textContent=
    energyText;

  document.getElementById("bringTitle").textContent=
    bringTitle;

  document.getElementById("bringCopy").textContent=
    bringText;

  document.getElementById("matterTitle").textContent=
    matterTitle;

  document.getElementById("matterCopy").textContent=
    matterText;

  document.getElementById("noticeCopy").textContent=
    noticeText;
}

function scrollQuestionToTop(){

  const header =
    document.querySelector("#questionView .question-header");

  if(!header){
    window.scrollTo({
      top:0,
      behavior:"instant"
    });
    return;
  }

  const top =
    header.getBoundingClientRect().top +
    window.scrollY -
    92;

  window.scrollTo({
    top:Math.max(0,top),
    behavior:"instant"
  });
}

function validQuestion(){

  const q=QUESTIONS[state.index];

  return selectedFor(q).length>0;
}


/* -------------------------------------------------------
   STEP 2 · WHAT AM I LOOKING FOR?
   ------------------------------------------------------- */

function step2Selected(q){
  return Array.isArray(step2State.answers[q.key])
    ? step2State.answers[q.key]
    : [];
}

function renderStep2(){

  const q=STEP2_QUESTIONS[step2State.index];

  document.getElementById("step2ProgressText")
    .textContent=
      `${step2State.index+1} of ${STEP2_QUESTIONS.length}`;

  document.getElementById("step2ProgressBar")
    .style.width=
      `${((step2State.index+1)/STEP2_QUESTIONS.length)*100}%`;

  document.getElementById("step2Question")
    .textContent=q.text;

  document.getElementById("step2Hint")
    .textContent=q.hint;

  const list=document.getElementById("step2Options");

  list.innerHTML="";

  const chosen=step2Selected(q);

  q.options.forEach((label,i)=>{

    const b=document.createElement("button");

    b.type="button";
    b.className="option";

    b.innerHTML=
      `<span class="option-key">${String.fromCharCode(65+i)}</span><span class="option-text"></span>`;

    b.querySelector(".option-text").textContent=label;

    if(chosen.includes(i)){
      b.classList.add("selected");
    }

    b.addEventListener("click",()=>{

      let current=step2Selected(q).slice();

      if(q.max===1){

        current=[i];

      }
      else if(current.includes(i)){

        current=current.filter(x=>x!==i);

      }
      else if(current.length<q.max){

        current.push(i);

      }
      else{

        current.shift();
        current.push(i);

      }

      step2State.answers[q.key]=current;

      persistStep2();

      renderStep2();

    });

    list.appendChild(b);

  });

  const follow=document.getElementById("step2Followup");
  const input=document.getElementById("step2Input");

  if(q.followup){

    follow.classList.remove("hidden");

    input.value=
      step2State.answers[q.key+"_text"] || "";

  }
  else{

    follow.classList.add("hidden");

    input.value="";

  }

  document.getElementById("step2BackBtn").hidden=
    step2State.index===0;

  document.getElementById("step2NextBtn").textContent=
    step2State.index===STEP2_QUESTIONS.length-1
      ?"See my decision frame →"
      :"Next →";

  document.getElementById("step2Error").textContent="";

}


function validStep2(){

  const q=STEP2_QUESTIONS[step2State.index];

  if(q.followup){
    return true;
  }

  return step2Selected(q).length>0;

}


function labelForStep2(key,index){

  const q=STEP2_QUESTIONS.find(
    item=>item.key===key
  );

  return q && q.options[index]
    ? q.options[index]
    : "";

}


// Deterministic synthesis: interpret selected evidence without inventing new facts.
function compassDecisionFrame(decision,matters,wants,note){
  const decisions={
    "Which course or degree should I choose?":["Finding the right course","You want to identify a course that fits your strengths, interests and future goals before committing."],
    "Which college should I choose?":["Choosing the right college","You want to identify which college best supports your learning, priorities and practical circumstances."],
    "Which course and college combination should I choose?":["Finding the right course and college","You want a course and institution that work together for your goals and circumstances."],
    "What direction should I explore?":["Finding your career direction","You want to discover suitable career pathways before committing to a course or college."],
    "I'm not sure yet":["Finding a starting point","You want clarity on the decision itself before narrowing down your educational options."]
  };
  const matterRules=[
    ["Strong learning and teaching","quality teaching","Quality learning"],
    ["Practical experience","real-world experience","Practical learning"],
    ["Freedom to explore different subjects","room to explore subjects","Room to explore"],
    ["Good people and community","a supportive community","Supportive learning"],
    ["Opportunities outside the classroom","opportunities beyond the classroom","Broader experiences"],
    ["A clear path into work","a clear route into work","Career readiness"],
    ["Flexibility to change direction","flexibility to change direction","Flexible learning"],
    ["Independence","independence","Independent learning"],
    ["A good balance outside academics","balance beyond academics","A balanced experience"],
    ["Being close to home","staying close to home","Learning close to home"],
    ["Affordability","affordability","Affordable learning"]
  ];
  const wantRules=[
    ["Confidence that I chose well","feel confident in your choice","Confidence in your choice"],
    ["Room to discover what I enjoy","discover your interests","Discovering your interests"],
    ["Skills I can actually use","develop useful skills","Useful skills"],
    ["A strong foundation for the future","build a strong foundation for the future","A strong foundation"],
    ["People I can learn with","learn alongside others","Learning with others"],
    ["Different experiences and opportunities","try different experiences","New experiences"],
    ["A chance to build something","create something of your own","Creating something"],
    ["A chance to make a difference","make a meaningful difference","Making a difference"],
    ["A clear route into a career","find a clear route into a career","A career direction"],
    ["Freedom to change my mind","keep the freedom to change direction","Freedom to explore"],
    ["A life that feels balanced","maintain a balanced life","A balanced future"]
  ];
  const join=items=>items.length<2?items.join(""):items.slice(0,-1).join(", ")+" and "+items[items.length-1];
  const m=matterRules.filter(rule=>matters.includes(rule[0]));
  const w=wantRules.filter(rule=>wants.includes(rule[0]));
  const hasM=value=>matters.includes(value),hasW=value=>wants.includes(value);
  let mt=m[0]?.[2]||"Still discovering what matters";
  if(hasM("Practical experience")&&hasM("Affordability"))mt="Practical and affordable learning";
  else if(hasM("Affordability")&&hasM("Being close to home"))mt="A practical choice close to home";
  else if(hasM("Practical experience")&&hasM("A clear path into work"))mt="Learning that leads to a career";
  else if(hasM("Freedom to explore different subjects")&&hasM("Flexibility to change direction"))mt="Space to explore and grow";
  else if(hasM("Good people and community")&&hasM("A good balance outside academics"))mt="A supportive, balanced experience";
  else if(hasM("Strong learning and teaching")&&hasM("Practical experience"))mt="Meaningful, practical learning";
  let wt=w[0]?.[2]||"Still shaping your future";
  if(hasW("A chance to make a difference")&&(hasW("A clear route into a career")||hasW("A strong foundation for the future")))wt="A meaningful future";
  else if(hasW("Skills I can actually use")&&hasW("A clear route into a career"))wt="Skills for a future career";
  else if(hasW("Room to discover what I enjoy")&&hasW("Freedom to change my mind"))wt="Freedom to discover your direction";
  else if(hasW("A chance to build something")&&hasW("Skills I can actually use"))wt="Learning through creating";
  const n=String(note||"").trim();
  // Reflect only explicit themes in free text; preserve the original note for review and research.
  let nt=n?"Your own perspective":"Still open to possibilities";
  if(/\bbiology\b/i.test(n)&&/\b(enjoy|like|love|interest(?:ed)?)\b/i.test(n)&&!/\b(?:don.t|do not|not|never|dislike|hate)\s+(?:really\s+)?(?:enjoy|like|love|interested)\b/i.test(n))nt="An interest in biology";
  const noteCopy=n?n:"You have not added any other considerations yet. Compass will work with the evidence you have shared.";
  const d=decisions[decision]||decisions["I'm not sure yet"];
  return {decisionTitle:d[0],decisionCopy:d[1],
    mattersTitle:mt,mattersCopy:m.length?"You value "+join(m.map(rule=>rule[1]))+". Compass will use these to assess your options.":"You are still working out what matters most. Compass will keep the decision open while exploring suitable pathways.",
    wantsTitle:wt,wantsCopy:w.length?"You want to "+join(w.map(rule=>rule[1]))+".":"You are still discovering what you want from the experience. Compass will help you explore that.",
    noteTitle:nt,noteCopy};
}
function buildStep2Summary(){
  const frame=compassDecisionFrame(selectedLabels(STEP2_QUESTIONS[0])[0],selectedLabels(STEP2_QUESTIONS[1]),selectedLabels(STEP2_QUESTIONS[2]),step2State.answers.note_text);
  const name=compassFirstName();
  document.getElementById("decisionFrameHeading").textContent=name?name+", your decision is becoming clearer.":"Your decision is becoming clearer.";
  // Keep the student's exact words as a quotation, not a change in Compass's narrative voice.
  frame.noteCopy=String(step2State.answers.note_text||"").trim()?"You shared: “"+String(step2State.answers.note_text).trim()+"”":frame.noteCopy;
  const fields={summaryDecision:"decisionTitle",summaryDecisionCopy:"decisionCopy",summaryMattersTitle:"mattersTitle",summaryMatters:"mattersCopy",summaryWantsTitle:"wantsTitle",summaryWants:"wantsCopy",summaryNoteTitle:"noteTitle",summaryNote:"noteCopy"};
  Object.entries(fields).forEach(([id,key])=>{document.getElementById(id).textContent=frame[key];});
}

/* -------------------------------------------------------
   STEP 3 · EXPLORE MY OPTIONS
   ------------------------------------------------------- */

function getStep2DecisionIndex(){

  const selected=step2Selected(
    STEP2_QUESTIONS[0]
  );

  return selected.length
    ? Number(selected[0])
    : 4;

}


/* -------------------------------------------------------
   STEP 3 · EXPLORE MY OPTIONS
   ------------------------------------------------------- */

function ensureStep3State(){

  if(
    !step3State ||
    typeof step3State!=="object"
  ){

    step3State={
      course:"",
      colleges:[]
    };

  }

  step3State.course=
    String(step3State.course||"").trim();

  if(!Array.isArray(step3State.colleges)){
    step3State.colleges=[];
  }

  step3State.colleges=
    step3State.colleges
      .map(value=>String(value||"").trim())
      .slice(0,3);

}


function renderStep3(){
  renderCompassContext();

  ensureStep3State();

  const courseInput=
    document.getElementById(
      "step3CourseInput"
    );

  const collegeList=
    document.getElementById(
      "step3CollegeList"
    );

  const addButton=
    document.getElementById(
      "step3AddCollegeBtn"
    );

  courseInput.value=
    step3State.course || "";

  collegeList.innerHTML="";

  /*
   * Always render at least one college field.
   */
  const values=
    step3State.colleges.length
      ? step3State.colleges
      : [""];

  values.forEach((value,index)=>{

    const row=
      document.createElement("div");

    row.className=
      "step3-college-row";

    row.innerHTML=`
      <div class="step3-college-number">
        ${index+1}
      </div>

      <input
        type="text"
        maxlength="160"
        data-step3-college="${index}"
        placeholder="${
          index===0
            ? "For example, VIT Vellore"
            : "Another college you are considering"
        }"
      >

      ${
        index>0
          ? `<button
               type="button"
               class="step3-remove-college"
               data-step3-remove="${index}"
             >Remove</button>`
          : ""
      }
    `;

    const input=
      row.querySelector("input");

    input.value=value;

    input.addEventListener(
      "input",
      ()=>{

        ensureStep3State();

        step3State.colleges[index]=
          input.value;

        persistStep3();

      }
    );

    const remove=
      row.querySelector(
        "[data-step3-remove]"
      );

    if(remove){

      remove.addEventListener(
        "click",
        ()=>{

          step3State.colleges.splice(
            index,
            1
          );

          persistStep3();

          renderStep3();

        }
      );

    }

    collegeList.appendChild(row);

  });

  addButton.disabled=
    values.length>=3;

  addButton.textContent=
    values.length>=3
      ? "Maximum of 3 colleges"
      : "+ Add another college";

  courseInput.oninput=()=>{

    step3State.course=
      courseInput.value;

    persistStep3();

  };

  document.getElementById(
    "step3Error"
  ).textContent="";

}


function validStep3(){

  ensureStep3State();

  const course=
    step3State.course.trim();

  const colleges=
    step3State.colleges
      .map(value=>String(value||"").trim())
      .filter(Boolean);

  /*
   * Require the course/direction and at least one
   * real college. Additional colleges are optional.
   */
  return true; // Existing choices are optional evidence, not prerequisites.

}


function buildStep3Summary(){

  ensureStep3State();

  const grid=
    document.getElementById(
      "step3SummaryGrid"
    );

  grid.innerHTML="";

  const courseCard=
    document.createElement("article");

  courseCard.className=
    "step3-summary-card";

  courseCard.innerHTML=`
    <span class="card-label">
      COURSE OR DIRECTION
    </span>

    <h2></h2>

    <p>
      This is the course or direction
      you want Compass to investigate.
    </p>

    <button
      type="button"
      class="summary-change-btn"
      id="changeStep3CourseInline"
    >
      Change →
    </button>
  `;

  courseCard.querySelector("h2")
    .textContent=
      step3State.course ||
      "Not specified";

  grid.appendChild(courseCard);

  step3State.colleges
    .filter(Boolean)
    .forEach((college,index)=>{

      const card=
        document.createElement("article");

      card.className=
        "step3-summary-card";

      card.innerHTML=`
        <span class="card-label">
          COLLEGE ${index+1}
        </span>

        <h2></h2>

        <p>
          We will check how well this college
          is equipped for the course and what
          matters to you.
        </p>

        <button
          type="button"
          class="summary-change-btn"
          data-step3-change-college="${index}"
        >
          Change →
        </button>
      `;

      card.querySelector("h2")
        .textContent=college;

      grid.appendChild(card);

    });

}


function openStep3(){

  step3State=step3SavedState();

  ensureStep3State();

  show("step3");

  renderStep3();

}


document.getElementById("step3BackBtn")
  .addEventListener(
    "click",
    ()=>{

      buildStep2Summary();

      show("step2Summary");

    }
  );


document.getElementById("step3AddCollegeBtn")
  .addEventListener(
    "click",
    ()=>{

      ensureStep3State();

      if(step3State.colleges.length>=3){
        return;
      }

      /*
       * Add a blank field. Do not persist an empty
       * college as an actual option.
       */
      step3State.colleges.push("");

      renderStep3();

      requestAnimationFrame(()=>{

        const inputs=
          document.querySelectorAll(
            "[data-step3-college]"
          );

        const last=
          inputs[inputs.length-1];

        if(last){

          last.focus();

          last.scrollIntoView({
            behavior:"smooth",
            block:"center"
          });

        }

      });

    }
  );


document.getElementById("step3NextBtn")
  .addEventListener(
    "click",
    ()=>{

      ensureStep3State();

      /*
       * Remove blank college rows before validating.
       */
      step3State.colleges=
        step3State.colleges
          .map(value=>String(value||"").trim())
          .filter(Boolean)
          .slice(0,3);

      persistStep3();

      if(!validStep3()){

        document.getElementById(
          "step3Error"
        ).textContent=
          !step3State.course.trim()
            ? "Add the course or direction you are considering."
            : "Add at least one college you are genuinely considering.";

        return;

      }

      buildStep3Summary();

      show("step3Summary");

    }
  );


document.getElementById("step3SaveBtn")
  .addEventListener(
    "click",
    ()=>{

      persistStep3();

      state.saveReturnView="step3";

      show("auth");

    }
  );


document.getElementById("changeStep3Btn")
  .addEventListener(
    "click",
    ()=>{

      openStep3();

    }
  );


document
  .getElementById("step3SummaryView")
  .addEventListener(
    "click",
    event=>{

      if(
        event.target.closest(
          "#changeStep3CourseInline"
        )
      ){

        openStep3();

        requestAnimationFrame(()=>{

          const input=
            document.getElementById(
              "step3CourseInput"
            );

          if(input){

            input.focus();

            input.scrollIntoView({
              behavior:"smooth",
              block:"center"
            });

          }

        });

        return;

      }

      const button=
        event.target.closest(
          "[data-step3-change-college]"
        );

      if(!button){
        return;
      }

      const index=
        Number(
          button.dataset.step3ChangeCollege
        );

      openStep3();

      requestAnimationFrame(()=>{

        const input=
          document.querySelector(
            `[data-step3-college="${index}"]`
          );

        if(input){

          input.focus();

          input.scrollIntoView({
            behavior:"smooth",
            block:"center"
          });

        }

      });

    }
  );


document.getElementById("step3ContinueBtn")
  .addEventListener(
    "click",
    openStep4
  );


/* -------------------------------------------------------
   STEP 4 · CHECK THE FIT
   ------------------------------------------------------- */

const STEP4_CRITERIA = [
  {
    key:"courseStrength",
    label:"Course strength",
    description:"How well the college seems equipped for the course you are considering."
  },
  {
    key:"practicalExperience",
    label:"Practical experience",
    description:"Projects, labs, internships, industry exposure or other ways to apply what you learn."
  },
  {
    key:"opportunities",
    label:"Opportunities beyond the classroom",
    description:"Clubs, competitions, research, entrepreneurship, exchange or other experiences."
  },
  {
    key:"environment",
    label:"People and learning environment",
    description:"The kind of people, support and everyday learning environment you would be around."
  },
  {
    key:"careerPath",
    label:"Path after college",
    description:"How clearly the college connects your course to further study, careers or work."
  },
  {
    key:"affordability",
    label:"Affordability and value",
    description:"What the overall cost means in relation to what the college offers you."
  }
];


const STEP4_EVIDENCE_LEVELS = [
  {
    value:"strong",
    label:"Strong evidence",
    description:"I have good reason to believe this is a strength."
  },
  {
    value:"some",
    label:"Some evidence",
    description:"There are positive signs, but I would like to verify them."
  },
  {
    value:"concern",
    label:"Concern",
    description:"Something here makes me hesitate."
  },
  {
    value:"unknown",
    label:"Not enough evidence",
    description:"I do not know enough yet to judge this."
  }
];


function createStep4Option(college,index){

  const criteria={};

  STEP4_CRITERIA.forEach(item=>{

    criteria[item.key]={
      level:"unknown",
      evidence:"",
      verify:""
    };

  });

  return {
    option:String(college||"").trim(),
    course:String(step3State.course||"").trim(),
    criteria
  };

}


function normaliseStep4Criteria(saved){

  const criteria={};

  STEP4_CRITERIA.forEach(item=>{

    const old=
      saved &&
      saved.criteria &&
      saved.criteria[item.key]
        ? saved.criteria[item.key]
        : {};

    criteria[item.key]={
      level:
        STEP4_EVIDENCE_LEVELS.some(
          level=>level.value===old.level
        )
          ? old.level
          : "unknown",

      evidence:
        String(old.evidence||"").trim(),

      verify:
        String(old.verify||"").trim()
    };

  });

  return criteria;

}


function ensureStep4Options(){

  ensureStep3State();

  const colleges=
    step3State.colleges
      .map(value=>String(value||"").trim())
      .filter(Boolean)
      .slice(0,3);

  const existing=
    Array.isArray(step4State.options)
      ? step4State.options
      : [];

  step4State.options=
    colleges.map((college,index)=>{

      /*
       * Match by college name first. This prevents answers
       * from moving to another college when the student edits
       * the Step 3 list.
       */
      const old=
        existing.find(
          item=>
            String(item.option||"").trim()===college
        )
        || {};

      /*
       * Migrate the old Step 4 structure where possible.
       */
      const migratedCriteria={};

      STEP4_CRITERIA.forEach(item=>{

        const oldCriterion=
          old.criteria &&
          old.criteria[item.key]
            ? old.criteria[item.key]
            : null;

        migratedCriteria[item.key]=
          oldCriterion
            ? {
                level:
                  oldCriterion.level || "unknown",
                evidence:
                  String(
                    oldCriterion.evidence||""
                  ).trim(),
                verify:
                  String(
                    oldCriterion.verify||""
                  ).trim()
              }
            : {
                level:"unknown",
                evidence:"",
                verify:""
              };

      });

      /*
       * If the student has an old fit answer, retain it as
       * context rather than silently throwing it away.
       */
      if(
        old.fit &&
        !Object.values(migratedCriteria)
          .some(item=>item.level!=="unknown")
      ){

        const oldLevel=
          old.fit==="Feels aligned"
            ? "some"
            : old.fit==="Some things fit, some need checking"
              ? "some"
              : "unknown";

        /*
         * Put the old general judgement into the course
         * strength criterion as a migration only.
         */
        migratedCriteria.courseStrength.level=
          oldLevel;

      }

      return {
        option:college,
        course:String(
          step3State.course||""
        ).trim(),
        criteria:migratedCriteria
      };

    });

}


function renderStep4Lens(){

  const lens=
    document.getElementById(
      "step4LensList"
    );

  lens.innerHTML="";

  const priorities=
    selectedLabels(
      STEP2_QUESTIONS[1]
    ).concat(
      selectedLabels(
        STEP2_QUESTIONS[2]
      )
    );

  const unique=[];

  priorities.forEach(priority=>{

    if(
      priority &&
      !unique.includes(priority)
    ){
      unique.push(priority);
    }

  });

  /*
   * Show the student's own priorities first.
   * Then explain the broader checks Compass will use.
   */
  if(unique.length){

    unique.slice(0,6)
      .forEach((priority,index)=>{

        const item=
          document.createElement("div");

        item.className=
          "step4-lens-item";

        item.innerHTML=`
          <strong></strong>
          <span>Priority ${index+1}</span>
        `;

        item.querySelector("strong")
          .textContent=priority;

        lens.appendChild(item);

      });

  }
  else{

    const item=
      document.createElement("div");

    item.className=
      "step4-lens-item";

    item.innerHTML=`
      <strong>Your priorities are still taking shape.</strong>
      <span>Compass will keep the broader decision factors in view.</span>
    `;

    lens.appendChild(item);

  }

}



function renderStep4(){
  ensureStep4Options();
  const name=compassFirstName();
  document.getElementById("fitHeading").textContent=name?name+", share what you know about your colleges.":"Share what you know about your colleges.";
  const container=document.getElementById("step4Options");
  container.replaceChildren();
  document.querySelector(".step4-lens-card").classList.add("hidden");
  document.querySelector(".step4-howto").classList.add("hidden");
  if(!step4State.options.length){
    const p=document.createElement("p");p.textContent="You have not shortlisted colleges yet. Compass will research suitable options for you.";container.appendChild(p);
  }
  step4State.options.forEach((item,index)=>{
    const card=document.createElement("article");card.className="step4-option-card";
    const header=document.createElement("div");header.className="step4-option-header";
    const title=document.createElement("h2");title.textContent=item.option;header.appendChild(title);card.appendChild(header);
    const body=document.createElement("div");body.className="step4-criteria";
    const hint=document.createElement("p");hint.textContent="Only share what you already know. You can leave every field blank.";body.appendChild(hint);
    STEP4_CRITERIA.forEach(criterion=>{
      const value=item.criteria[criterion.key];
      const label=document.createElement("label");label.className="parent-share-field compass-fit-field";
      const caption=document.createElement("span");caption.textContent=criterion.label+" (optional)";
      const input=document.createElement("textarea");input.rows=2;input.maxLength=800;input.placeholder="Anything you know, have heard, or want Compass to check";
      input.value=[value.evidence,value.verify].filter(Boolean).join("\n");
      input.addEventListener("input",()=>{value.evidence=input.value;value.verify="";value.level="unknown";persistStep4();});
      label.append(caption,input);body.appendChild(label);
    });
    card.appendChild(body);container.appendChild(card);
  });
  document.getElementById("step4Error").textContent="";
  requestAnimationFrame(scrollQuestionToTop);
}

function buildStep4Summary(){
  ensureStep4Options();
  const name=compassFirstName();
  document.getElementById("fitSummaryHeading").textContent=name?name+", Compass will take it from here.":"Compass will take it from here.";
  const grid=document.getElementById("step4SummaryGrid");grid.replaceChildren();
  let count=0;
  step4State.options.forEach((item,index)=>{
    const notes=STEP4_CRITERIA.map(c=>({label:c.label,value:item.criteria[c.key]})).filter(c=>c.value.evidence||c.value.verify||c.value.level!=="unknown");
    if(!notes.length)return;
    count++;
    const card=document.createElement("article");card.className="step4-summary-card";
    const h=document.createElement("h2");h.textContent=item.option;card.appendChild(h);
    notes.forEach(note=>{const p=document.createElement("p");p.textContent=note.label+": "+[note.value.evidence,note.value.verify].filter(Boolean).join(" ");if(!note.value.evidence&&!note.value.verify)p.textContent+=step5EvidenceLabel(note.value.level);card.appendChild(p);});
    const change=document.createElement("button");change.type="button";change.className="summary-change-btn";change.dataset.step4Change=index;change.textContent="Change →";card.appendChild(change);grid.appendChild(card);
  });
  if(!count){const p=document.createElement("p");p.textContent="No extra college information was provided. Compass will research the options and assess them against your priorities.";grid.appendChild(p);}
}

function openStep4(){

  step4State=step4SavedState();

  ensureStep4Options();

  show("step4");
  renderStep4();

}


document.getElementById("skipFitBtn").addEventListener("click",()=>{persistStep4();openStep5();});

document.getElementById("step4BackBtn")
  .addEventListener(
    "click",
    ()=>{

      buildStep3Summary();

      show("step3Summary");

    }
  );


document.getElementById("step4NextBtn")
  .addEventListener(
    "click",
    ()=>{

      ensureStep4Options();

      persistStep4();
      buildStep4Summary();

      show("step4Summary");

    }
  );


document.getElementById("step4SaveBtn")
  .addEventListener(
    "click",
    ()=>{

      persistStep4();

      state.saveReturnView="step4";

      show("auth");

    }
  );


document.getElementById("changeStep4Btn")
  .addEventListener(
    "click",
    openStep4
  );


document
  .getElementById("step4SummaryView")
  .addEventListener(
    "click",
    event=>{

      const button=
        event.target.closest(
          "[data-step4-change]"
        );

      if(!button){
        return;
      }

      const index=
        Number(button.dataset.step4Change);

      if(!step4State.options[index]){
        return;
      }

      openStep4();

      requestAnimationFrame(()=>{

        const cards=
          document.querySelectorAll(
            ".step4-option-card"
          );

        const card=cards[index];

        if(card){

          card.scrollIntoView({
            behavior:"smooth",
            block:"start"
          });

        }

      });

    }
  );


/* -------------------------------------------------------
   STEP 5 · MY COMPASS
   ------------------------------------------------------- */

function cleanList(values){
  return values.map(value=>String(value||"").trim()).filter(Boolean);
}

function selectedLabels(question){
  return cleanList(
    step2Selected(question).map(i=>labelForStep2(question.key,i))
  );
}

function firstStep1Labels(key){
  return cleanList(answerLabels(key));
}

function makeSentenceList(items){
  if(!items.length) return "";
  if(items.length===1) return items[0];
  if(items.length===2) return items[0]+" and "+items[1];
  return items.slice(0,-1).join(", ")+", and "+items[items.length-1];
}

function step5OptionItems(){

  ensureStep3State();
  ensureStep4Options();

  return step3State.colleges
    .map((college,index)=>{

      const step4=
        step4State.options[index] || {};

      const criteria=
        step4.criteria || {};

      return {
        name:String(college||"").trim(),

        course:String(
          step3State.course || ""
        ).trim(),

        criteria,

        fit:step4.fit || "",

        findOut:String(
          step4.findOut || ""
        ).trim()

      };

    })
    .filter(option=>option.name);

}


function step5PriorityTerms(){

  const matters=
    selectedLabels(
      STEP2_QUESTIONS[1]
    );

  const wants=
    selectedLabels(
      STEP2_QUESTIONS[2]
    );

  /*
   * Keep the student's language intact.
   * We use it as a qualitative lens rather than
   * pretending we can calculate an exact score.
   */
  return cleanList(
    matters.concat(wants)
  ).filter(
    (value,index,array)=>
      array.indexOf(value)===index
  );

}


function step5CriterionMatchesPriority(
  criterion,
  priorities
){

  const text=
    String(
      criterion.label+
      " "+
      criterion.description
    ).toLowerCase();

  return priorities.some(priority=>{

    const words=
      String(priority)
        .toLowerCase()
        .split(/\s+/)
        .filter(word=>word.length>3);

    return words.some(word=>
      text.includes(word)
    );

  });

}


function step5EvidenceLabel(level){

  if(level==="strong"){
    return "Strong evidence";
  }

  if(level==="some"){
    return "Some evidence";
  }

  if(level==="concern"){
    return "Concern";
  }

  return "Not enough evidence";

}


function step5BuildAnalysis(){

  const priorities=
    step5PriorityTerms();

  const options=
    step5OptionItems();

  const analysed=
    options.map(option=>{

      const strong=[];
      const some=[];
      const concerns=[];
      const unknown=[];

      STEP4_CRITERIA.forEach(criterion=>{

        const value=
          option.criteria[criterion.key] || {
            level:"unknown",
            evidence:"",
            verify:""
          };

        const item={
          key:criterion.key,
          label:criterion.label,
          description:criterion.description,
          evidence:String(
            value.evidence||""
          ).trim(),
          verify:String(
            value.verify||""
          ).trim(),
          level:value.level || "unknown",
          priority:
            step5CriterionMatchesPriority(
              criterion,
              priorities
            )
        };

        if(item.level==="strong"){
          strong.push(item);
        }
        else if(item.level==="some"){
          some.push(item);
        }
        else if(item.level==="concern"){
          concerns.push(item);
        }
        else{
          unknown.push(item);
        }

      });

      const priorityStrong=
        strong.filter(item=>item.priority);

      const prioritySome=
        some.filter(item=>item.priority);

      const priorityConcerns=
        concerns.filter(item=>item.priority);

      const priorityUnknown=
        unknown.filter(item=>item.priority);

      return {
        ...option,
        strong,
        some,
        concerns,
        unknown,
        priorityStrong,
        prioritySome,
        priorityConcerns,
        priorityUnknown
      };

    });


  /*
   * We deliberately do not create a numerical score.
   *
   * The order is based first on evidence against the
   * student's stated priorities, then on broader evidence.
   */
  const ranked=
    [...analysed].sort((a,b)=>{

      const aPriorityStrong=
        a.priorityStrong.length;

      const bPriorityStrong=
        b.priorityStrong.length;

      if(
        aPriorityStrong!==
        bPriorityStrong
      ){

        return (
          bPriorityStrong-
          aPriorityStrong
        );

      }

      const aPriorityConcerns=
        a.priorityConcerns.length;

      const bPriorityConcerns=
        b.priorityConcerns.length;

      if(
        aPriorityConcerns!==
        bPriorityConcerns
      ){

        return (
          aPriorityConcerns-
          bPriorityConcerns
        );

      }

      const aStrong=
        a.strong.length;

      const bStrong=
        b.strong.length;

      return bStrong-aStrong;

    });


  const strongest=
    ranked[0] || null;


  /*
   * Identify meaningful differences between options.
   * This is the heart of the decision-support layer.
   */
  const tradeoffs=[];

  for(
    let i=0;
    i<ranked.length;
    i++
  ){

    for(
      let j=i+1;
      j<ranked.length;
      j++
    ){

      const first=ranked[i];
      const second=ranked[j];

      const firstAdvantages=
        first.strong.filter(item=>
          second.concerns.some(
            other=>other.key===item.key
          )
        );

      const secondAdvantages=
        second.strong.filter(item=>
          first.concerns.some(
            other=>other.key===item.key
          )
        );

      if(
        firstAdvantages.length ||
        secondAdvantages.length
      ){

        tradeoffs.push({
          first:first.name,
          second:second.name,
          firstAdvantages:
            firstAdvantages.slice(0,3),
          secondAdvantages:
            secondAdvantages.slice(0,3)
        });

      }

    }

  }


  /*
   * Find the most important unknowns.
   * Priority unknowns come first because those can
   * actually affect the decision.
   */
  const evidenceGaps=[];

  ranked.forEach(option=>{

    option.priorityUnknown
      .forEach(item=>{

        evidenceGaps.push({
          option:option.name,
          criterion:item.label,
          verify:item.verify
        });

      });

    option.unknown
      .filter(item=>!item.priority)
      .forEach(item=>{

        evidenceGaps.push({
          option:option.name,
          criterion:item.label,
          verify:item.verify
        });

      });

    option.prioritySome
      .forEach(item=>{

        if(item.verify){

          evidenceGaps.push({
            option:option.name,
            criterion:item.label,
            verify:item.verify
          });

        }

      });

  });


  const uniqueGaps=[];

  evidenceGaps.forEach(gap=>{

    const key=
      gap.option+"|"+gap.criterion;

    if(
      !uniqueGaps.some(
        item=>
          item.option+"|"+item.criterion===key
      )
    ){

      uniqueGaps.push(gap);

    }

  });


  /*
   * Create practical next actions.
   */
  const nextActions=[];

  uniqueGaps.forEach(gap=>{

    if(nextActions.length>=3){
      return;
    }

    const action=
      gap.verify
        ? `Verify ${gap.criterion.toLowerCase()} at ${gap.option}: ${gap.verify}`
        : `Find reliable evidence about ${gap.criterion.toLowerCase()} at ${gap.option}.`;

    if(!nextActions.includes(action)){
      nextActions.push(action);
    }

  });


  if(
    nextActions.length<3 &&
    ranked.length>1
  ){

    const action=
      "Compare the leading options side by side on the two or three priorities that matter most to you.";

    if(!nextActions.includes(action)){
      nextActions.push(action);
    }

  }


  if(
    nextActions.length<3
  ){

    const action=
      "Talk to a current student or recent graduate to test what the published information does not tell you.";

    if(!nextActions.includes(action)){
      nextActions.push(action);
    }

  }


  /*
   * Interpretation.
   */
  let interpretation="";

  if(!strongest){

    interpretation=
      "There is not enough information yet to make a useful comparison.";

  }
  else if(ranked.length===1){

    interpretation=
      `${strongest.name} has some useful evidence behind it, but Compass cannot tell you whether it is the right choice without another option to compare.`;

  }
  else{

    const second=
      ranked[1];

    const strongDifference=
      strongest.priorityStrong.length-
      second.priorityStrong.length;

    const concernDifference=
      strongest.priorityConcerns.length-
      second.priorityConcerns.length;

    if(
      strongDifference>0 &&
      concernDifference<=0
    ){

      interpretation=
        `${strongest.name} currently has the strongest evidence against the priorities you have said matter most. This is the leading college on student-reported evidence; use Compass research to test the recommendation before committing.`;

    }
    else{

      interpretation=
        "There is not yet a clear front-runner. The options have different strengths and gaps, so the next useful step is to investigate the differences that matter most to you.";

    }

  }


  return {
    priorities,
    options,
    ranked,
    strongest,
    tradeoffs,
    evidenceGaps:uniqueGaps.slice(0,8),
    nextActions:nextActions.slice(0,3),
    interpretation
  };

}


function buildStep5Data(){

  const interests=
    firstStep1Labels("interests");

  const strengths=
    firstStep1Labels("strengths");

  const matters=
    selectedLabels(
      STEP2_QUESTIONS[1]
    );

  const wants=
    selectedLabels(
      STEP2_QUESTIONS[2]
    );

  const analysis=
    step5BuildAnalysis();

  const questions=
    analysis.evidenceGaps.map(
      gap=>{

        return gap.verify
          ? `${gap.option}: ${gap.verify}`
          : `${gap.option}: find out more about ${gap.criterion.toLowerCase()}.`;

      }
    );

  let nextTitle=
    "Keep learning before you decide.";

  let nextCopy=
    analysis.interpretation;

  if(
    analysis.nextActions.length
  ){

    nextTitle=
      "What could make this decision clearer.";

    nextCopy=
      analysis.nextActions[0];

  }

  return {
    interests,
    strengths,
    matters,
    wants,
    course:String(
      step3State.course||""
    ).trim(),
    options:analysis.ranked,
    priorities:analysis.priorities,
    tradeoffs:analysis.tradeoffs,
    evidenceGaps:analysis.evidenceGaps,
    questions,
    nextActions:analysis.nextActions,
    strongest:analysis.strongest,
    interpretation:analysis.interpretation,
    nextTitle,
    nextCopy
  };

}


function addStep5Card(
  grid,
  label,
  title,
  copy,
  className=""
){

  const card=
    document.createElement("article");

  card.className=
    "step5-card "+className;

  card.innerHTML=
    '<span class="card-label"></span>'+
    '<h2></h2><p></p>';

  card.querySelector(
    ".card-label"
  ).textContent=label;

  card.querySelector("h2")
    .textContent=title;

  card.querySelector("p")
    .textContent=copy;

  grid.appendChild(card);

}



function compassPlainText(value){
  return String(value||"").replace(/https?:\/\/[^\s]+|[^ \n]+/g,word=>/^https?:\/\//i.test(word)?word:word.replace(/\*{1,3}|_{2,3}|`/g,""))
    .split(/(https?:\/\/[^\s]+)/gi).map(segment=>{
      if(/^https?:\/\/\S+$/i.test(segment))return segment;
      return segment.replace(/(\d)\s*[\u2013\u2014\u2015]\s*(?=\d)/g,"$1 to ")
        .replace(/[ \t]*[\u2013\u2014\u2015][ \t]*/g,", ")
        .replace(/([.!?:;,])\s*,\s*/g,"$1 ");
    }).join("").replace(/^[ \t]*#{1,6}\s+/gm,"").trim();
}
function replaceCompassName(text,oldName,newName){
  const escaped=oldName.replace(/[.*+?^$()|[\]\\{}]/g,"\\$&");
  return text.replace(new RegExp("(^|[^\\p{L}\\p{M}])"+escaped+"(?=$|[^\\p{L}\\p{M}])","gu"),(_,prefix)=>prefix+newName);
}

function compassFirstName(saved){
  if(saved?.reportId&&saved.firstName)return saved.firstName;
  return (String(state.answers.__studentName||"").trim().split(/\s+/)[0]||"").replace(/[^\p{L}\p{M}'’-]/gu,"").slice(0,60);
}
function personaliseParentLanguage(value,name){
  if(!name)return value;
  const possessive=name+"’s";
  return String(value||"")
    .replace(/(^|[.!?]\s+|\n\s*)Their (?=(?:mathematics|academic|school|biology|computer science|physics|chemistry|results|grades|marks|interests|strengths|experience|experiences|project|projects|performance|stated wish|interest|ability|curiosity|preferences)\b)/g,(_,prefix)=>prefix+possessive+" ")
    .replace(/(^|[.!?]\s+|\n\s*)They (have|are|enjoy|want|need|show|prefer|like|hope|plan|bring|demonstrate|appear|seem|can|could|should|would|may|might|will|also enjoy|also have)\b/g,(_,prefix,verb)=>prefix+name+" "+({have:"has",are:"is",enjoy:"enjoys",want:"wants",need:"needs",show:"shows",prefer:"prefers",like:"likes",hope:"hopes",plan:"plans",bring:"brings",demonstrate:"demonstrates",appear:"appears",seem:"seems","also enjoy":"also enjoys","also have":"also has"}[verb]||verb))
    .replace(/\band they have (gone beyond classroom work|built|completed|developed|shown|demonstrated|worked on|participated|already)\b/g,(_,tail)=>"and "+name+" has "+tail)
    .replace(/\bthey (would|could|should|may|might|can) (enjoy|benefit|prefer|find|explore|consider|plan actively|need|choose)\b/g,(_,modal,verb)=>name+" "+modal+" "+verb)
    .replace(/\b([Hh]elp|[Ee]ncourage|[Ss]upport) them (check|explore|understand|compare|prepare|apply|speak|visit|verify|decide|identify|research|build|develop|find|learn)\b/g,(_,verb,action)=>verb+" "+name+" "+action);
}
function compassParentText(saved){
  let value=compassPlainText(saved.parentSummary);
  const name=compassFirstName(saved);
  if(saved.firstName && saved.firstName!==name)value=replaceCompassName(value,saved.firstName,name||"your child");
  if(name){
    value=value.replace(/\bthe student[’']s\b/gi,()=>name+"’s").replace(/\bthe student\b/gi,()=>name);
  }
  return personaliseParentLanguage(value,name);
}

function compassSourceText(saved){
  return "Research sources ("+saved.researchedAt.slice(0,10)+"):\n"+saved.sources.map((source,i)=>"["+(i+1)+"] "+compassPlainText(source.title)+": "+source.url).join("\n");
}
function personaliseCollegePathway(text,name){
  if(!name)return text;
  const possessive=name+"’s";
  return String(text||"").split(/(https?:\/\/[^\s]+)/gi).map(segment=>{
    if(/^https?:\/\//i.test(segment))return segment;
    return segment
      .replace(/\byour family[’']s budget\b/gi,"the family’s budget")
      .replace(/\byourself\b/gi,()=>name)
      .replace(/\byou[’']re\b/gi,()=>name+" is")
      .replace(/\byou[’']ve\b/gi,()=>name+" has")
      .replace(/\byou[’']ll\b/gi,()=>name+" will")
      .replace(/\byou[’']d\b/gi,()=>name+" would")
      .replace(/\byou (are|have|need|want|prefer|meet|qualify|receive|secure|choose|apply|plan|know|enjoy|do)\b/gi,(_,verb)=>name+" "+({are:"is",have:"has",need:"needs",want:"wants",prefer:"prefers",meet:"meets",qualify:"qualifies",receive:"receives",secure:"secures",choose:"chooses",apply:"applies",plan:"plans",know:"knows",enjoy:"enjoys",do:"does"}[verb.toLowerCase()]))
      .replace(/\byour\b/gi,()=>possessive)
      .replace(/\byou\b/gi,()=>name);
  }).join("");
}
function compassParentCollegeText(saved){
  return personaliseCollegePathway(compassReportBody(saved?.sections?.["COURSES AND COLLEGES"]||"",saved),compassFirstName(saved));
}
function buildParentSummary(){
  const saved=compassCurrentReport();
  return saved ? compassParentText(saved)+"\n\nRecommended college pathway\n"+compassParentCollegeText(saved)+"\n\n"+compassSourceText(saved)+"\n\nPrepared by Compass using student evidence and AI-assisted research. Educational guidance, not a guarantee." : "";
}
function renderParentPreview(saved){
  const node=document.getElementById("parentSummaryText");node.replaceChildren();if(!saved)return;
  const name=compassFirstName(saved);
  const tag=document.createElement("p");tag.className="eyebrow";tag.textContent="THE EVOLVE FOUNDATION · COMPASS";
  const title=document.createElement("h2");title.textContent=name?name+"’s Compass Decision Report":"Compass Decision Report";
  node.append(tag,title);
  const body=compassParentText(saved);
  const collegeText=compassParentCollegeText(saved);
  let pathwayAdded=false;
  function addPathway(){if(pathwayAdded||!collegeText)return;pathwayAdded=true;const h=document.createElement("h3");h.textContent="Recommended college pathway";const p=document.createElement("p");p.textContent=collegeText;node.append(h,p);}
  const pieces=body.split(/\n\s*\n/).filter(Boolean);
  let support=false;
  pieces.forEach((piece,i)=>{
    const lines=piece.trim().split("\n");
    if(/^how (?:you|parents) can support/i.test(lines[0])){
      addPathway();
      const h=document.createElement("h3");h.textContent=name?"How you can support "+name:"How you can support the next step";node.appendChild(h);support=true;lines.shift();
    }else if(!support&&i===pieces.length-1&&pieces.length>1&&/^(?:over the next|parents can|you can|encourage|help |support |in the next|during the next)/i.test(piece)){
      addPathway();
      const h=document.createElement("h3");h.textContent=name?"How you can support "+name:"How you can support the next step";node.appendChild(h);support=true;
    }
    if(lines.join("\n").trim()){const p=document.createElement("p");p.textContent=lines.join("\n");node.appendChild(p);}
  });
  addPathway();
  if(!support){const h=document.createElement("h3");h.textContent=name?"How you can support "+name:"How you can support the next step";const p=document.createElement("p");p.textContent="Discuss the recommendation together, help verify course requirements and costs, and encourage practical experience before making a final choice.";node.append(h,p);}
  const details=document.createElement("details");const summary=document.createElement("summary");summary.textContent="Research sources and methodology";details.appendChild(summary);const list=document.createElement("ol");
  saved.sources.forEach(source=>{if(!/^https?:\/\//i.test(source.url))return;const li=document.createElement("li"),link=document.createElement("a");link.href=source.url;link.textContent=compassPlainText(source.title);link.target="_blank";link.rel="noopener noreferrer";li.appendChild(link);list.appendChild(li);});
  const note=document.createElement("p");note.textContent="Prepared using educational responses and AI-assisted research. Guidance, not a guarantee. Research date: "+saved.researchedAt.slice(0,10);details.append(list,note);node.appendChild(details);
}

function renderStep5(){
  const grid=document.getElementById("step5StudentGrid");
  const saved=compassCurrentReport();
  grid.replaceChildren();grid.hidden=false;
  document.getElementById("parentSummaryPanel").classList.add("hidden");
  const shareReady=Boolean(saved);
  document.getElementById("parentSummaryBtn").classList.toggle("hidden",!shareReady);
  document.getElementById("parentSummaryBtn").disabled=!shareReady;
  document.querySelector("#step5View .step5-next").classList.add("hidden");
  renderParentPreview(saved);
  document.getElementById("parentSummaryStatus").textContent="";
  document.getElementById("compassParentNote").value="";
  document.getElementById("step5Heading").textContent=saved?(compassFirstName(saved)?compassFirstName(saved)+", your Compass decision report":"My Compass decision report"):"Let's find your direction.";
  document.getElementById("step5Intro").textContent=saved?"Your recommended direction, the evidence behind it and a practical plan for what comes next.":"Compass will connect your experiences, priorities and academic context with real-world research.";
  const shell=document.getElementById("compassReportShell");
  shell.classList.toggle("compass-report-layout",Boolean(saved));
  const nav=document.getElementById("compassReportNav"),journey=document.getElementById("compassJourneyPanel");
  nav.classList.toggle("hidden",!saved);
  journey.replaceChildren();journey.hidden=true;
  document.getElementById("step5BackBtn").classList.toggle("hidden",Boolean(saved));
  document.getElementById("changeStep5Btn").classList.toggle("hidden",Boolean(saved));
  document.querySelector("#step5View .step5-actions").classList.toggle("hidden",Boolean(saved));
  renderCompassRecommendation(grid);
  if(saved){renderCompassReportNavigation(saved);compassHistoryPanel(journey,{reportMenu:true});}
  else compassHistoryPanel(grid);
}

function renderCompassReportNavigation(saved){
  const nav=document.getElementById("compassReportNav"),grid=document.getElementById("step5StudentGrid"),journey=document.getElementById("compassJourneyPanel"),parent=document.getElementById("parentSummaryPanel");
  nav.replaceChildren();grid.hidden=false;journey.hidden=true;journey.dataset.section="reports";
  const disclosure=document.createElement("button");disclosure.type="button";disclosure.className="compass-nav-toggle";disclosure.textContent="My Compass menu";disclosure.setAttribute("aria-expanded","false");
  const links=document.createElement("div");links.className="compass-nav-links";nav.append(disclosure,links);
  disclosure.addEventListener("click",()=>{const open=nav.classList.toggle("menu-open");disclosure.setAttribute("aria-expanded",String(open));});
  const section=label=>{const p=document.createElement("p");p.className="compass-nav-label";p.textContent=label;links.appendChild(p);};
  function activate(button){links.querySelectorAll("button").forEach(b=>{b.classList.toggle("is-active",b===button);if(b===button)b.setAttribute("aria-current","true");else b.removeAttribute("aria-current");});nav.classList.remove("menu-open");disclosure.setAttribute("aria-expanded","false");}
  function item(label,action){const b=document.createElement("button");b.type="button";b.className="compass-nav-item";b.textContent=label;b.addEventListener("click",()=>action(b));links.appendChild(b);return b;}
  function displayReport(button,id){activate(button);grid.hidden=false;journey.hidden=true;parent.classList.add("hidden");requestAnimationFrame(()=>document.getElementById(id)?.scrollIntoView({behavior:"smooth",block:"start"}));}
  function displayJourney(button,mode){activate(button);grid.hidden=true;parent.classList.add("hidden");journey.hidden=false;journey.dataset.section=mode;journey.querySelectorAll("[data-journey-section]").forEach(n=>n.hidden=n.dataset.journeySection!==mode);const heading=journey.querySelector(".compass-history-panel > h2");if(heading)heading.hidden=mode==="revisit";journey.scrollIntoView({behavior:"smooth",block:"start"});}
  section("MY COMPASS");
  const home=item("My recommendation",b=>displayReport(b,"compassDirectionSection"));activate(home);
  item("Courses and colleges",b=>displayReport(b,"compassCollegeSection"));
  item("My action plan",b=>displayReport(b,"compassActionSection"));
  item("Parent summary",b=>{activate(b);grid.hidden=true;journey.hidden=true;parent.classList.remove("hidden");renderParentPreview(saved);parent.scrollIntoView({behavior:"smooth",block:"start"});});
  section("MY JOURNEY");
  item("My reports",b=>displayJourney(b,"reports"));
  item("Revisit Compass",b=>displayJourney(b,"revisit"));
  const allowance=document.createElement("p");allowance.className="compass-nav-allowance";allowance.id="compassRevisitAllowance";links.appendChild(allowance);
  section("REPORT");
  item("Download report",()=>document.getElementById("compassPrintReport")?.click());
  section("ACCOUNT");
  item("Sign out",signOutCompass);
}

function openStep5(){
  compassArchiveSelection=null;
  step5State=step5SavedState();
  step5State.reviewed=true;
  persistStep5();
  show("step5");
  renderStep5();
  requestAnimationFrame(scrollQuestionToTop);

}

document.getElementById("step4ContinueBtn").addEventListener("click",openStep5);

document.getElementById("step5BackBtn").addEventListener("click",()=>{
  compassArchiveSelection=null;
  buildStep4Summary();
  show("step4Summary");
});

document.getElementById("changeStep5Btn").addEventListener("click",()=>{
  compassArchiveSelection=null;
  openStep4();
});


document.getElementById("parentSummaryBtn").addEventListener(
  "click",
  ()=>{
    if(!compassCurrentReport())return;
    const panel=
      document.getElementById("parentSummaryPanel");

    panel.classList.toggle("hidden");

    if(!panel.classList.contains("hidden")){

      renderParentPreview(compassCurrentReport());

      requestAnimationFrame(()=>{
        panel.scrollIntoView({
          behavior:"smooth",
          block:"start"
        });
      });

    }
  }
);


document.getElementById("copyParentSummaryBtn").addEventListener(
  "click",
  async()=>{

    if(!compassCurrentReport())return;
    const text=buildParentSummary()+"\n\n"+document.getElementById("compassParentNote").value.trim();

    const status=
      document.getElementById(
        "parentSummaryStatus"
      );

    try{

      await navigator.clipboard.writeText(text);

      status.textContent=
        "Copied. You can paste this into a message to your parent.";

    }
    catch(e){

      status.textContent=
        "Copy is not available here. Select the summary and copy it.";

    }

  }
);


document.getElementById("sendParentSummaryBtn").addEventListener(
  "click",
  async()=>{

    const currentReport=compassCurrentReport();
    if(!currentReport)return;
    const emailInput=
      document.getElementById(
        "parentEmailInput"
      );

    const summaryInput=
      document.getElementById(
        "parentSummaryText"
      );

    const status=
      document.getElementById(
        "parentSummaryStatus"
      );

    const button=
      document.getElementById(
        "sendParentSummaryBtn"
      );

    const parentEmail=
      emailInput.value.trim();

    const summaryText=buildParentSummary();

    if(!parentEmail){
      status.textContent=
        "Enter your parent's email address first.";
      emailInput.focus();
      return;
    }

    if(!emailInput.checkValidity()){
      status.textContent=
        "Please enter a valid parent email address.";
      emailInput.focus();
      return;
    }

    if(!summaryText){
      status.textContent=
        "Add a little to the snapshot before sending it.";

      return;
    }

    const data=
      buildStep5Data();

    button.disabled=true;
    status.textContent=
      "Sending your Compass snapshot…";

    try{

      const response=
        await fetch(
          "../api/compass/parent-summary",
          {
            method:"POST",
            headers:{
              "Content-Type":"application/json"
            },
            body:JSON.stringify({
              parentEmail,
              assessmentId:compassAccountId||state.answers.__assessmentId,
              reportId:currentReport.reportId,
              note:document.getElementById("compassParentNote").value.trim()
            })
          }
        );

      const payload=
        await response.json();

      if(!response.ok || !payload.ok){
        throw new Error(
          payload.message||
          "We could not send the Compass snapshot just now."
        );
      }

      status.textContent=
        `Sent to ${parentEmail}.`;

    }
    catch(error){

      status.textContent=
        error.message||
        "We could not send the Compass snapshot just now.";

    }
    finally{
      button.disabled=false;
    }

  }
);


async function compassVerifiedAccount(){
  if(state.answers.__needsRegistration===true)return false;
  const res=await fetch("../api/compass/session",{cache:"no-store"});
  if(res.status===401||res.status===404)return false;
  if(!res.ok)throw Error("Could not check your Compass account. Please try again.");
  const payload=await res.json();
  return payload.ok&&applyCompassAccount(payload.session);
}
function applyCompassAccount(account){
  const name=normalizeCompassName(account?.data?.__studentName||account?.name);
  if(!name||name.toLowerCase()!==compassFirstName().toLowerCase()||!account.assessmentId||account.assessmentId!==state.answers.__assessmentId){
    compassAccountStudent="";compassAccountId="";localStorage.removeItem(PAYMENT_KEY);return false;
  }
  compassAccountId=account.assessmentId;compassAccountStudent=name;state.email=account.email||"";
  if(account.data?.__paid===true)localStorage.setItem(PAYMENT_KEY,"true");else localStorage.removeItem(PAYMENT_KEY);
  return true;
}
async function continueAfterReflection(){
  const button=document.getElementById("continueBtn");button.disabled=true;
  try{if(await compassVerifiedAccount()){if(localStorage.getItem(PAYMENT_KEY)==="true"){step2State=step2SavedState();show("step2");renderStep2();}else show("payment");}else{state.recoverOnly=Boolean(state.answers.__assessmentId);state.authPurpose=state.recoverOnly?"signin":"register";state.saveReturnView="payment";show("auth");}}catch(e){window.alert(e.message);}finally{button.disabled=false;}
}
async function updateCheckoutDisclosure(){
  const text=document.getElementById("compassPaymentDisclosure");
  try{const r=await fetch("../api/compass/payment",{cache:"no-store"});const data=await r.json();
    text.textContent=data.mode==="test"?"Preview: Razorpay test payments only. No real money is collected.":data.mode==="live"?"Live one-time payment of ₹999. No subscription.":"New purchases are not open. Existing customers can check payment status.";
  }catch(e){text.textContent="Could not confirm checkout availability. Please try again.";}
}
async function compassPayment(action,fields={}){
  const response=await fetch("../api/compass/payment",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,...fields,assessmentId:state.answers.__assessmentId})});
  const result=await response.json();
  if(!response.ok||!result.ok)throw Error(result.message||"Checkout could not be completed.");
  return result;
}
function compassUnlock(){
  localStorage.setItem(PAYMENT_KEY,"true");
  step2State=step2SavedState();show("step2");renderStep2();
}
function loadRazorpay(){
  if(window.Razorpay)return Promise.resolve();
  return new Promise((resolve,reject)=>{
    const script=document.createElement("script");
    script.src="https://checkout.razorpay.com/v1/checkout.js";script.onload=resolve;
    script.onerror=()=>{script.remove();reject(Error("Could not load Razorpay. Check your connection and try again."));};
    document.head.appendChild(script);
  });
}
async function openPaidCompass(recoverOnly=false){
  const button=document.getElementById("paymentBtn"),check=document.getElementById("paymentCheckBtn"),status=document.getElementById("paymentStatus");
  if(button.disabled)return;
  button.disabled=true;check.disabled=true;status.textContent="Checking your Compass account…";
  let checkoutOpen=false;
  const release=()=>{button.disabled=false;check.disabled=false;};
  try{
    if(!await compassVerifiedAccount()){state.recoverOnly=Boolean(state.answers.__assessmentId);state.authPurpose=state.recoverOnly?"signin":"register";state.saveReturnView="payment";show("auth");return;}
    if(localStorage.getItem(PAYMENT_KEY)==="true"){compassUnlock();return;}
    const result=await compassPayment(recoverOnly===true?"recover":"create");
    if(result.paid){compassUnlock();return;}
    if(result.pending||recoverOnly===true){status.textContent=result.message||"No confirmed payment found yet. You can retry checkout.";return;}
    await loadRazorpay();
    const checkout=new window.Razorpay({
      key:result.key,order_id:result.orderId,amount:result.amount,currency:result.currency,
      name:"The Evolve Foundation",description:result.mode==="live"?"Compass · Full assessment":"Compass · Full assessment (test payment)",
      prefill:{name:compassFirstName(),email:state.email},theme:{color:"#285b4a"},
      handler:async payment=>{
        status.textContent="Verifying your payment…";
        try{
          const verified=await compassPayment("verify",payment);
          if(verified.paid)compassUnlock();
          else status.textContent=verified.message||"Payment is pending. Check payment status shortly.";
        }catch(e){status.textContent=e.message+" Use Check payment status to recover."; }
        finally{release();}
      },
      modal:{ondismiss:()=>{status.textContent="Checkout closed. If you paid, use Check payment status.";release();}}
    });
    checkout.on("payment.failed",()=>{status.textContent="Payment was not completed. Retry in checkout or close it to check your status.";});
    status.textContent=result.mode==="live"?"Complete your payment in Razorpay.":"Complete the test payment in Razorpay.";
    checkout.open();checkoutOpen=true;
  }catch(e){status.textContent=e.message;}
  finally{if(!checkoutOpen)release();}
}
document.getElementById("paymentCheckBtn").addEventListener("click",()=>openPaidCompass(true));

document.getElementById("paymentBtn")
  .addEventListener(
    "click",
    openPaidCompass
  );


document.getElementById("changeStep1Btn")
  .addEventListener(
    "click",
    ()=>{

      state.index=0;

      show("question");
      renderQuestion();

      requestAnimationFrame(scrollQuestionToTop);

    }
  );


document.getElementById("continueBtn").addEventListener("click",continueAfterReflection);

document.getElementById("step2BackBtn")
  .addEventListener(
    "click",
    ()=>{

      if(step2State.index>0){

        step2State.index--;

        persistStep2();

        renderStep2();

      }
      else{

        show("reflection");

      }

    }
  );


document.getElementById("step2NextBtn")
  .addEventListener(
    "click",
    ()=>{

      const q=STEP2_QUESTIONS[step2State.index];

      if(!validStep2()){

        document.getElementById("step2Error")
          .textContent=
            "Choose at least one response to continue.";

        return;

      }

      if(q.followup){

        step2State.answers.note_text=
          document.getElementById("step2Input")
            .value
            .trim();

        persistStep2();

      }

      if(
        step2State.index<
        STEP2_QUESTIONS.length-1
      ){

        step2State.index++;

        persistStep2();

        renderStep2();

      }
      else{

        buildStep2Summary();

        show("step2Summary");

      }

    }
  );


document.querySelectorAll("[data-step2-change]")
  .forEach(button=>{

    button.addEventListener(
      "click",
      ()=>{

        const index=
          Number(
            button.dataset.step2Change
          );

        step2State.index=
          Math.max(
            0,
            Math.min(
              index,
              STEP2_QUESTIONS.length-1
            )
          );

        persistStep2();

        show("step2");
        renderStep2();

        requestAnimationFrame(
          scrollQuestionToTop
        );

      }
    );

  });


document.getElementById("changeStep2Btn")
  .addEventListener(
    "click",
    ()=>{

      step2State.index=0;

      persistStep2();

      show("step2");
      renderStep2();

      requestAnimationFrame(
        scrollQuestionToTop
      );

    }
  );


document.getElementById("step2ContinueBtn")
  .addEventListener(
    "click",
    openStep3
  );


/* -------------------------------------------------------
   NAVIGATION
   ------------------------------------------------------- */

function normalizeCompassName(value){
  const name=String(value||"").trim().split(/\s+/)[0].normalize("NFC");
  return /^[\p{L}\p{M}][\p{L}\p{M}'’-]{0,59}$/u.test(name)?name:"";
}

let compassStarting=false;
async function start(){
  if(compassStarting)return;
  const input=document.getElementById("welcomeStudentName");
  const name=normalizeCompassName(input.value);
  const error=document.getElementById("welcomeNameError");
  if(!name){error.textContent="Please enter your first name.";input.focus();return;}
  error.textContent="";

  if((step5State.research||state.answers.__studentName)&&!window.confirm("Start a new assessment on this device? The unfinished answers on this device will be replaced. Any reports already saved to your account remain available."))return;
  // Close the previous browser session before starting a different student.
  compassStarting=true;
  try{const r=await fetch("../api/compass/sign-out",{method:"POST"});if(!r.ok)throw Error("Could not switch student.");}catch(e){error.textContent="Could not start a separate session. Please try again.";return;}finally{compassStarting=false;}
  compassArchiveSelection=null;state.recoverOnly=false;state.authPurpose="";state.email="";
  state.index=0;
  state.answers={__studentName:name,__needsRegistration:true};
  compassAccountStudent="";compassAccountId="";compassAccountRunning=false;clearTimeout(compassAutoSaveTimer);
  state.name=name;

  localStorage.removeItem(KEY);
  localStorage.removeItem(INDEX_KEY);
  localStorage.removeItem(VIEW_KEY);
  localStorage.removeItem(PAYMENT_KEY);
  localStorage.removeItem(STEP2_KEY);
  localStorage.removeItem(STEP3_KEY);
  localStorage.removeItem(STEP4_KEY);
  localStorage.removeItem(STEP5_KEY);

  step2State={
    index:0,
    answers:{}
  };

  step3State={
    options:[
      {name:"",course:"",college:"",why:""},
      {name:"",course:"",college:"",why:""},
      {name:"",course:"",college:"",why:""}
    ]
  };

  step4State={
    options:[]
  };

  step5State={
    reviewed:false
  };

  persist();
  document.getElementById("saveBtn").hidden=false;

  show("question");

  renderQuestion();
  requestAnimationFrame(scrollQuestionToTop);
}


document.getElementById("startBtn")
  .addEventListener("click",start);


// Resume is handled by the secure email link.


document.getElementById("backBtn")
  .addEventListener("click",()=>{

    if(state.index>0){

      state.index--;

      persist();

      renderQuestion();

      requestAnimationFrame(scrollQuestionToTop);

    }

  });


document.getElementById("nextBtn")
  .addEventListener("click",()=>{

    const q=QUESTIONS[state.index];

    if(!validQuestion()){

      document.getElementById("questionError").textContent=
        "Choose at least one response to continue.";

      return;
    }

    if(q.followup){

      state.answers[q.key+"_example"]=
        document.getElementById("followupInput")
          .value
          .trim();

      persist();

    }

    if(state.index<QUESTIONS.length-1){

      state.index++;

      persist();

      renderQuestion();

      requestAnimationFrame(scrollQuestionToTop);

    }
    else{

      buildReflection();

      show("reflection");

    }

  });





document.getElementById("requestAnotherLink").addEventListener("click",()=>{state.recoverOnly=true;state.authPurpose="signin";state.saveReturnView="welcome";show("auth");});

document.getElementById("backToReflection")
  .addEventListener("click",()=>show(state.saveReturnView||"welcome"));


/* -------------------------------------------------------
   SAVE AND EMAIL
   ------------------------------------------------------- */

document.getElementById("saveBtn")
  .addEventListener("click",async()=>{

    const q=QUESTIONS[state.index];

    if(q.followup){

      state.answers[q.key+"_example"]=
        document.getElementById("followupInput")
          .value
          .trim();

    }

    persist();

    try{if(await compassVerifiedAccount()){const saved=await saveCompassDraft();window.alert(saved?"Your Compass progress is saved. You can return using your email sign-in link.":"Your answers remain on this device. Online saving did not complete; please retry before leaving.");return;}}catch(e){window.alert(e.message);return;}
    state.recoverOnly=false;state.authPurpose="save";
    state.saveReturnView = state.step || "welcome";

    show("auth");

  });


document.getElementById("authForm")
  .addEventListener("submit",async(e)=>{

    e.preventDefault();

    const btn=
      e.currentTarget.querySelector("button");

    const status=
      document.getElementById("authStatus");

    state.name=state.recoverOnly?"":normalizeCompassName(state.answers.__studentName||document.getElementById("nameInput").value);
    if(state.name&&!state.recoverOnly){state.answers.__studentName=state.name;persist();}

    state.email=
      document.getElementById("emailInput")
        .value
        .trim();

    btn.disabled=true;

    status.textContent=state.recoverOnly?"Sending your secure sign-in link…":"Saving your Compass…";

    try{
      if(!state.recoverOnly){
        const purpose=state.authPurpose==="save"?"save":"checkout";
        const response=await fetch("../api/compass/start-session",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:state.email,name:state.name,answers:compassDraftSnapshot(),purpose,index:state.index,adultConsent:document.getElementById("compassAdultConsent").checked,privacyConsentVersion:"compass-adult-pilot-v1"})});
        const payload=await response.json();
        if(!response.ok||!payload.ok)throw Error(payload.message||"Could not save your Compass.");
        // Registration is not sign-in. Only the secure email link can issue an authenticated session.
        localStorage.removeItem(PAYMENT_KEY);
        compassAccountStudent="";compassAccountId="";compassAccountRunning=false;
        state.authPurpose="";state.recoverOnly=false;
        document.getElementById("continueMessage").textContent="We saved your reflection. Check "+state.email+" for a secure link, then choose Continue securely to verify your email and continue Compass. No payment is taken before verification.";
        show("continue");
        return;
      }

      const r=
        await fetch(
          "../api/compass/request-link",
          {
            method:"POST",
            headers:{
              "Content-Type":"application/json"
            },
            body:JSON.stringify({
              email:state.email,
              name:state.name,
              recoverOnly:true,
              index:state.index
            })
          }
        );

      const payload=
        await r.json();

      if(!r.ok || !payload.ok){

        throw new Error(
          payload.message||
          "We could not save your Compass just now."
        );

      }

      document.getElementById("continueMessage").textContent=`If a Compass account exists for ${state.email}, a secure sign-in link will arrive there. If you have not registered yet, start with the free Know Me reflection.`;
      state.recoverOnly=false;
      state.authPurpose="";
      show("continue");

    }
    catch(err){

      status.textContent=
        err.message||
        "We could not save your Compass just now.";

    }
    finally{

      btn.disabled=false;

    }

  });


/* -------------------------------------------------------
   INITIALISE
   ------------------------------------------------------- */

async function resumeFromSavedCompass({account=null,preloadReport=false}={}){
  // Local storage is a draft cache, not proof of payment.
  localStorage.removeItem(PAYMENT_KEY);delete state.answers.__paid;
  let verified=false;
  if(account){
    verified=applyCompassAccount(account);
    if(!verified)throw Error("Could not restore your saved assessment.");
  }else{
    try{verified=await compassVerifiedAccount();}catch(e){if(preloadReport)throw e;/* free reflection remains available */}
  }
  if(!verified){
    step5State={reviewed:false};localStorage.removeItem(STEP5_KEY);
    delete state.answers.__step5;
  }
  const preferredView=state.answers.__compass_view||localStorage.getItem(VIEW_KEY);
  if(Number.isInteger(Number(state.answers.__compass_index)))state.index=Math.max(0,Math.min(Number(state.answers.__compass_index),QUESTIONS.length-1));
  delete state.answers.__compass_view;delete state.answers.__compass_index;

  if(state.answers.__step2){

    const savedStep2=state.answers.__step2;

    step2State={
      index:Number(savedStep2.index)||0,
      answers:
        savedStep2.answers &&
        typeof savedStep2.answers==="object"
          ? savedStep2.answers
          : {}
    };

    persistStep2();

    delete state.answers.__step2;

  }

  if(state.answers.__step3){

    const savedStep3=
      state.answers.__step3;

    if(
      savedStep3 &&
      typeof savedStep3==="object"
    ){

      /*
       * New Step 3 structure:
       * one course + up to three colleges.
       */
      if(
        typeof savedStep3.course==="string" &&
        Array.isArray(savedStep3.colleges)
      ){

        step3State={
          course:savedStep3.course,
          colleges:savedStep3.colleges
            .map(value=>String(value||"").trim())
            .filter(Boolean)
            .slice(0,3)
        };

        persistStep3();

      }

      /*
       * Backward compatibility with any Compass saved
       * before the Step 3 architecture change.
       */
      else if(
        Array.isArray(savedStep3.options)
      ){

        const first=
          savedStep3.options[0] || {};

        step3State={
          course:String(
            first.course ||
            first.name ||
            ""
          ).trim(),

          colleges:savedStep3.options
            .map(option=>
              String(
                option &&
                option.college ||
                ""
              ).trim()
            )
            .filter(Boolean)
            .slice(0,3)
        };

        persistStep3();

      }

    }

    delete state.answers.__step3;

  }


  if(state.answers.__step4){

    const savedStep4=
      state.answers.__step4;

    if(
      savedStep4 &&
      Array.isArray(savedStep4.options)
    ){

      step4State={
        options:savedStep4.options
      };

      persistStep4();

    }

    delete state.answers.__step4;

  }


  if(state.answers.__step5){

    const savedStep5=state.answers.__step5;

    if(savedStep5 && typeof savedStep5==="object"){
      step5State=savedStep5;
      persistStep5();
    }

    delete state.answers.__step5;

  }



  persist();
  if(state.answers.__needsRegistration===true&&preferredView&&preferredView!=="question"&&preferredView!=="reflection"){
    state.recoverOnly=false;state.authPurpose="register";state.saveReturnView="payment";show("auth");return;
  }
  if(preloadReport&&verified&&(preferredView==="step5"||(!preferredView&&step5State.reviewed))){
    await preloadCompassSavedReport();
    if(compassCurrentReport()){openStep5();return;}
  }
  if(preloadReport&&!verified&&preferredView==="step5"){
    const error=Error("Sign in again to access your saved report.");error.needsSignIn=true;throw error;
  }
  if(preferredView==="question"){show("question");renderQuestion();document.getElementById("saveBtn").hidden=false;return;}
  if(preferredView==="reflection"){buildReflection();show("reflection");return;}
  if(preferredView==="payment"){if(localStorage.getItem(PAYMENT_KEY)==="true")compassUnlock();else show("payment");return;}
  if(["step2","step2Summary","step3","step3Summary","step4","step4Summary","step5"].includes(preferredView)&&localStorage.getItem(PAYMENT_KEY)!=="true"){
    show("payment");return;
  }
  if(localStorage.getItem(PAYMENT_KEY)==="true"){
    if(preferredView==="step2"){show("step2");renderStep2();return;}
    if(preferredView==="step2Summary"){buildStep2Summary();show("step2Summary");return;}
    if(preferredView==="step3"){openStep3();return;}
    if(preferredView==="step3Summary"){buildStep3Summary();show("step3Summary");return;}
    if(preferredView==="step4"){openStep4();return;}
    if(preferredView==="step4Summary"){buildStep4Summary();show("step4Summary");return;}
    if(preferredView==="step5"){openStep5();return;}
  }
  if(localStorage.getItem(PAYMENT_KEY)==="true" && step5State.reviewed){
    openStep5();
    return;
  }

  if(
    localStorage.getItem(PAYMENT_KEY)==="true" &&
    localStorage.getItem(STEP4_KEY)
  ){

    step4State=step4SavedState();

    openStep4();

    return;

  }

  if(
    localStorage.getItem(PAYMENT_KEY)==="true" &&
    localStorage.getItem(STEP3_KEY)
  ){

    step3State=step3SavedState();

    openStep3();

    return;

  }

  if(
    localStorage.getItem(PAYMENT_KEY)==="true" &&
    localStorage.getItem(STEP2_KEY)
  ){

    step2State=step2SavedState();

    show("step2");
    renderStep2();

    return;

  }

  const has=Object.keys(state.answers).length>0;

  if(!has){
    show("welcome");
    return;
  }

  const savedIndex=Number(
    localStorage.getItem(INDEX_KEY) || 0
  );

  state.index=Math.max(
    0,
    Math.min(savedIndex,QUESTIONS.length-1)
  );

  document.getElementById("saveBtn").hidden=false;

  show("question");
  renderQuestion();

  requestAnimationFrame(scrollQuestionToTop);
}


/* Compass V2: evidence and research, using the existing Step 3 and Step 5 cards. */
function renderCompassContext(){
  document.getElementById("compassAcademicContext")?.remove();
  const card=document.createElement("article");
  card.className="step3-course-card";
  card.id="compassAcademicContext";
  const heading=document.createElement("h2");
  heading.textContent="Your academic and practical context";
  card.appendChild(heading);
  const hint=document.createElement("p");
  hint.className="field-help";
  hint.textContent="Share what you know. Leave unknown details blank. Do not include names, contact details or other identifying information.";
  card.appendChild(hint);
  const fields=[
    ["education","Current class/year, curriculum and subjects"],
    ["performance","Recent marks, academic strengths and challenges"],
    ["budget","Approximate annual budget and financial constraints"],
    ["location","Preferred study locations and travel constraints"],
    ["experience","Projects, activities or experiences that show what you can do"]
  ];
  const context=state.answers.__compassContext||(state.answers.__compassContext={});
  fields.forEach(([key,label])=>{
    const wrapper=document.createElement("label");
    wrapper.className="parent-share-field";
    const title=document.createElement("span");
    title.textContent=label;
    const input=document.createElement("textarea");
    input.rows=2; input.maxLength=600; input.value=context[key]||"";
    input.addEventListener("input",()=>{state.answers.__compassContext[key]=input.value.trim();persist();});
    wrapper.append(title,input);card.appendChild(wrapper);
  });
  document.querySelector("#step3View .step3-course-card").before(card);
}
function compassResearchEvidence(){
  const self=QUESTIONS.map(q=>({question:q.text,choices:answerLabels(q.key),example:String(state.answers[q.key+"_example"]||"").slice(0,600)}));
  const priorities=STEP2_QUESTIONS.map(q=>({question:q.text,choices:selectedLabels(q)}));
  const data=buildStep5Data();
  return {self,priorities,context:state.answers.__compassContext||{},courseConsidered:data.course,
    colleges:data.options.map(o=>({name:o.name,criteria:o.criteria})),studentEvidenceNote:String(step2State.answers.note_text||"").slice(0,600)};
}
function compassEvidenceMatches(value,evidence){
  const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
  try{return JSON.stringify(canonical(JSON.parse(value)))===JSON.stringify(canonical(evidence));}catch{return false;}
}
function compassCurrentReport(){
  if(compassArchiveSelection)return compassArchiveSelection;
  const saved=step5State.research;
  return saved && saved.sections && typeof saved.parentSummary==="string" && typeof saved.receipt==="string" && Array.isArray(saved.sources) && typeof saved.researchedAt==="string" && (!saved.reportId||!saved.firstName||saved.firstName.toLowerCase()===compassFirstName().toLowerCase()) && compassEvidenceMatches(saved.fingerprint,compassResearchEvidence()) ? saved : null;
}
function matchingCompassReport(reports){
  const evidence=compassResearchEvidence();
  return [...reports].reverse().find(record=>compassEvidenceMatches(record.fingerprint,evidence)&&(!step5State.reassessmentDraft||record.reportId!==step5State.reassessmentBaseId));
}
async function preloadCompassSavedReport(){
  // Never use a browser-cached report without checking this exact account's ledger.
  const res=await fetch("../api/compass/recommend",{cache:"no-store",...(typeof AbortSignal.timeout==="function"?{signal:AbortSignal.timeout(15000)}:{})});
  if(!res.ok){const error=Error("Could not check your saved report.");error.needsSignIn=res.status===401;throw error;}
  const data=await res.json();
  if(state.answers.__assessmentId&&data.assessmentId!==state.answers.__assessmentId){const e=Error("Your Compass account changed.");e.needsSignIn=true;throw e;}
  if(!Array.isArray(data.reports))throw Error("Could not check your saved report.");
  compassAccountRunning=data.jobStatus==="running";
  const matching=matchingCompassReport(data.reports);
  if(matching)compassUseReport(matching);
  else if(step5State.research){delete step5State.research;persistStep5();}
}
function compassDraftSnapshot(){
  const step5={...step5State};
  if(step5.research?.reportId){step5.reportId=step5.research.reportId;delete step5.research;}
  return {...state.answers,__compass_index:state.index,__compass_view:state.step,__step2:step2State,__step3:step3State,__step4:step4State,__step5:step5,__paid:localStorage.getItem(PAYMENT_KEY)==="true"};
}
function queueCompassAutosave(){
  if(state.answers.__needsRegistration===true)return;
  if(!compassAccountStudent||compassRestoring||compassResearchBusy||compassAccountRunning||compassArchiveSelection||!["question","reflection","payment","step2","step2Summary","step3","step3Summary","step4","step4Summary","step5"].includes(state.step)||compassAccountStudent.toLowerCase()!==compassFirstName().toLowerCase())return;
  clearTimeout(compassAutoSaveTimer);
  compassSaveStatus("Saving…");
  compassAutoSaveTimer=setTimeout(saveCompassDraft,800);
}
function compassSaveStatus(text){const el=document.getElementById("compassSaveStatus");if(el){el.textContent=text;el.hidden=!text;}}
async function saveCompassDraft(){
  if(state.answers.__needsRegistration===true)return;
  if(compassAutoSaveBusy){compassAutoSavePending=true;return;}
  if(!compassAccountStudent||compassRestoring||compassResearchBusy||compassAccountRunning||compassArchiveSelection||!["question","reflection","payment","step2","step2Summary","step3","step3Summary","step4","step4Summary","step5"].includes(state.step)||compassAccountStudent.toLowerCase()!==compassFirstName().toLowerCase())return;
  compassAutoSaveBusy=true;
  try{
    const r=await fetch("../api/compass/save",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({assessmentId:state.answers.__assessmentId,answers:compassDraftSnapshot(),status:"in_progress"})});
    if(r.ok){compassSaveStatus("Saved to My Compass");return true;}
    else if(r.status===401||r.status===409&&(await r.json().catch(()=>({}))).code==="ASSESSMENT_CHANGED"){compassAccountStudent="";compassAccountId="";compassSaveStatus("Sign in to save online. Your answers remain on this device.");}
    else compassSaveStatus("Saved on this device only — online save did not complete.");
  }catch(e){compassSaveStatus("Offline — answers saved on this device only.");}
  finally{compassAutoSaveBusy=false;if(compassAutoSavePending){compassAutoSavePending=false;queueCompassAutosave();}}
}
function showCompassLoading(){
  document.getElementById("compassLoadingTitle").textContent="Opening your Compass…";
  document.getElementById("compassLoadingMessage").textContent="Checking your saved progress.";
  document.getElementById("compassLoadingSpinner").hidden=false;
  document.getElementById("compassLoadingActions").hidden=true;
  show("loading");
}
function compassLoadingFailure(error,retry){
  document.getElementById("compassLoadingTitle").textContent=error.needsSignIn?"Sign in again":"We couldn’t open your Compass";
  document.getElementById("compassLoadingMessage").textContent=error.needsSignIn?"Request a fresh secure link to access your saved assessment and reports.":"We couldn’t check your saved progress just now. Try again — you do not need to make another payment.";
  document.getElementById("compassLoadingSpinner").hidden=true;
  document.getElementById("compassLoadingActions").hidden=false;
  const button=document.getElementById("compassLoadingRetry");button.hidden=Boolean(error.needsSignIn);button.onclick=retry;
  document.getElementById("compassLoadingSignIn").onclick=()=>{state.recoverOnly=true;state.authPurpose="signin";state.saveReturnView="welcome";show("auth");};
  show("loading");
}
async function restoreCompassAccount(){
  if(compassRestoring)return;
  compassRestoring=true;clearTimeout(compassAutoSaveTimer);compassArchiveSelection=null;
  showCompassLoading();
  try{
    const r=await fetch("../api/compass/session",{cache:"no-store"});
    if(!r.ok){const error=Error("Could not restore Compass.");error.needsSignIn=r.status===401;throw error;}
    const result=await r.json();const data=result.session?.data;if(!result.ok||!data||typeof data!=="object")throw Error("No saved assessment is available.");
    [KEY,INDEX_KEY,VIEW_KEY,PAYMENT_KEY,STEP2_KEY,STEP3_KEY,STEP4_KEY,STEP5_KEY].forEach(key=>localStorage.removeItem(key));
    state.answers={...data,__assessmentId:result.session.assessmentId};state.index=Number(data.__compass_index)||0;state.name=result.session.name||"";state.email=result.session.email||"";
    step2State={index:0,answers:{}};step3State={course:"",colleges:[]};step4State={options:[]};step5State={reviewed:false};
    persist();await resumeFromSavedCompass({account:result.session,preloadReport:true});
    if(new URLSearchParams(location.search).has("verified"))history.replaceState(null,"",location.pathname);
  }catch(e){compassLoadingFailure(e,restoreCompassAccount);}finally{compassRestoring=false;}
}
async function resumeCompassReport(){
  showCompassLoading();
  try{await resumeFromSavedCompass({preloadReport:true});}
  catch(e){compassLoadingFailure(e,resumeCompassReport);}
}
function compassUseReport(record){
  step5State={reviewed:true,reportSaved:true,research:record};
  persistStep5();
}
function compassViewArchived(record){
  compassArchiveSelection=record;
  show("step5");renderStep5();requestAnimationFrame(scrollQuestionToTop);
}
function startCompassReassessment(fresh,record){
  const message=fresh?"Start a fresh reassessment? Your previous answers will not carry forward, but your original report will remain available. Your complimentary reassessment is used only when new research succeeds.":"Review your existing answers? Your previous responses will be retained so you can update them. Your original report will remain available. Your complimentary reassessment is used only when new research succeeds.";
  if(!fresh&&!record.assessment&&!compassEvidenceMatches(record.fingerprint,compassResearchEvidence())){window.alert("The original answers are not available on this device. Please restore your saved assessment before reviewing them.");return;}
  if(!window.confirm(message))return;
  const name=record.firstName||compassFirstName();
  const original=record.assessment;
  compassArchiveSelection=null;
  if(fresh){
    state.answers={__studentName:name,__assessmentId:compassAccountId||state.answers.__assessmentId};step2State={index:0,answers:{}};step3State={course:"",colleges:[]};step4State={options:[]};
  }else if(original){
    const {__step2,__step3,__step4,__step5,__paid,__compass_index,__compass_view,...answers}=original;
    state.answers={...answers,__studentName:name,__assessmentId:compassAccountId||state.answers.__assessmentId};
    step2State=__step2||{index:0,answers:{}};step3State=__step3||{course:"",colleges:[]};step4State=__step4||{options:[]};
  }
  state.index=0;step5State={reviewed:false,reassessmentDraft:true,reassessmentBaseId:record.reportId};
  localStorage.setItem(PAYMENT_KEY,"true");
  persist();persistStep2();persistStep3();persistStep4();persistStep5();
  document.getElementById("saveBtn").hidden=false;show("question");renderQuestion();requestAnimationFrame(scrollQuestionToTop);
}
function compassHistoryPanel(container,{welcome=false,reportMenu=false}={}){
  const panel=document.createElement("article");panel.className="step5-card step5-options-card compass-history-panel";panel.hidden=true;
  container.prepend(panel);
  let wasRunning=!welcome&&!reportMenu&&compassAccountRunning;
  const reconnect=()=>{
    if(!panel.isConnected||welcome&&!wasRunning||!welcome&&state.step!=="step5")return;
    const status=document.querySelector("#step5StudentGrid .compass-research-status");
    if(!welcome&&state.step==="step5"&&status)status.textContent="Could not check your report status just now. Retrying automatically. You do not need to pay again.";
    setTimeout(load,5000);
  };
  async function load(){
    if(!panel.isConnected||(welcome?state.step!=="welcome":state.step!=="step5"))return;
    try{
      const res=await fetch("../api/compass/recommend",{cache:"no-store",...(typeof AbortSignal.timeout==="function"?{signal:AbortSignal.timeout(15000)}:{})});
      if(!res.ok){if(res.status===401){if(!welcome&&state.step==="step5"){const error=Error("Your sign-in session expired.");error.needsSignIn=true;compassLoadingFailure(error,restoreCompassAccount);}return;}reconnect();return;}
      const data=await res.json();
      if(!panel.isConnected||(welcome?state.step!=="welcome":state.step!=="step5"))return;
      const reports=Array.isArray(data.reports)?data.reports:[];
      const localName=compassFirstName();
      if(!welcome&&state.answers.__assessmentId&&data.assessmentId!==state.answers.__assessmentId){
        compassAccountStudent="";compassAccountId="";localStorage.removeItem(PAYMENT_KEY);
        const error=Error("Your Compass account changed.");error.needsSignIn=true;compassLoadingFailure(error,restoreCompassAccount);return;
      }
      compassAccountId=data.assessmentId||"";
      compassAccountStudent=data.studentName||data.draftStudentName||"";
      compassAccountRunning=data.jobStatus==="running";
      if(!welcome&&!compassArchiveSelection&&data.studentName&&localName&&data.studentName.toLowerCase()!==localName.toLowerCase()){
        panel.hidden=false;panel.textContent="This account belongs to another student. Sign in using the correct student’s secure Compass link.";const signIn=document.createElement("button");signIn.type="button";signIn.className="secondary-btn";signIn.textContent="Sign in";signIn.addEventListener("click",()=>{state.recoverOnly=false;state.saveReturnView="step5";show("auth");});panel.appendChild(signIn);return;
      }
      const running=data.jobStatus==="running";
      if(welcome){
        if(state.answers.__needsRegistration===true){compassAccountStudent="";compassAccountId="";compassAccountRunning=false;return;}
        panel.replaceChildren();
        panel.hidden=!data.hasDraft&&!reports.length&&!running;
        if(panel.hidden)return;
        const heading=document.createElement("h2");heading.textContent=compassAccountStudent?"Welcome back, "+compassAccountStudent+".":"Welcome back.";
        const copy=document.createElement("p");copy.textContent=running?"Your recommendation is being prepared. Return to My Compass to check its progress.":reports.length?"Your personalised recommendation and saved reports are ready in My Compass.":"Your saved assessment is ready to continue.";
        const open=document.createElement("button");open.type="button";open.className="primary-btn";open.textContent=reports.length||running?"Open My Compass →":"Continue saved assessment →";
        open.addEventListener("click",()=>{if(running||data.hasDraft)restoreCompassAccount();else if(reports.length)compassViewArchived(reports[reports.length-1]);});
        const signOut=document.createElement("button");signOut.type="button";signOut.className="secondary-btn";signOut.textContent="Sign out";signOut.addEventListener("click",signOutCompass);
        panel.append(heading,copy,open,signOut);
        document.getElementById("viewSavedCompassBtn").classList.add("hidden");
        document.getElementById("compassLocalResume").hidden=true;
        document.querySelector(".compass-entry-new").hidden=true;
        document.querySelector(".compass-entry-returning").hidden=true;
        panel.classList.add("compass-welcome-account");
        if(running&&state.step==="welcome")setTimeout(load,4000);
        return;
      }
      if(!welcome&&!compassArchiveSelection&&!compassCurrentReport()){
        const matching=matchingCompassReport(reports);
        if(matching){compassUseReport(matching);renderStep5();return;}
      }
      panel.replaceChildren();
      panel.hidden=!reportMenu&&!reports.length&&!running&&data.jobStatus!=="interrupted"&&data.jobStatus!=="failed"&&data.remaining>0&&!(welcome&&data.hasDraft);
      const heading=document.createElement("h2");heading.textContent=(data.studentName?data.studentName+"’s ":"")+"Compass reports";panel.appendChild(heading);
      if(welcome&&data.hasDraft){const resume=document.createElement("button");resume.type="button";resume.className="secondary-btn";resume.textContent=running?"Check research progress →":"Continue saved assessment →";resume.addEventListener("click",restoreCompassAccount);panel.appendChild(resume);}
      const reportList=document.createElement("div");reportList.dataset.journeySection="reports";panel.appendChild(reportList);
      reports.forEach((record,index)=>{
        const row=document.createElement("div");row.className="compass-history-row";
        const label=document.createElement("strong");label.textContent=(index===0?"Original report":"Reassessment")+" · "+String(record.researchedAt||"").slice(0,10);
        const direction=document.createElement("p");direction.textContent=String(record.sections?.["RECOMMENDED DIRECTION"]||"").split("\n")[0];
        const view=document.createElement("button");view.type="button";view.className="secondary-btn";view.textContent="View report →";view.addEventListener("click",()=>compassViewArchived(record));
        row.append(label,direction,view);reportList.appendChild(row);
      });
      const note=document.createElement("p");
      note.textContent=running?"Compass is researching your recommendation. You can return to check the result.":data.jobStatus==="interrupted"?"The previous research request was interrupted. You can safely retry. No completed report was used.":data.jobStatus==="failed"?"The previous research request did not complete. You can retry without using a report.":reports.length===0?(data.remaining?"Your first report is available to generate.":"A purchase entitlement is required.") :data.remaining?data.remaining+" complimentary reassessment available.":"Your included report allowance has been used. Your saved reports remain available.";
      reportList.appendChild(note);
      const revisit=document.createElement("div");revisit.dataset.journeySection="revisit";panel.appendChild(revisit);
      const revisitHeading=document.createElement("h2");revisitHeading.textContent="Clarity grows with experience.";revisit.appendChild(revisitHeading);
      const revisitNote=document.createElement("p");revisitNote.textContent=running?"Research is currently in progress.":data.remaining&&reports.length?"Your Compass includes one complimentary reassessment. Your original report stays available.": "No complimentary reassessment is available right now. Your saved reports remain accessible.";revisit.appendChild(revisitNote);
      if(reports.length&&data.remaining>0&&!running){
        const record=reports[reports.length-1];
        if(record.assessment||(!welcome&&compassEvidenceMatches(record.fingerprint,compassResearchEvidence()))){
          const review=document.createElement("button");review.type="button";review.className="secondary-btn";review.textContent="Revisit my existing answers";review.addEventListener("click",()=>startCompassReassessment(false,record));const option=document.createElement("div");option.className="compass-revisit-option";const copy=document.createElement("p");copy.textContent="Keep your previous responses and update anything that has changed.";option.append(review,copy);revisit.appendChild(option);
        }
        const fresh=document.createElement("button");fresh.type="button";fresh.className="secondary-btn";fresh.textContent="Start a fresh reassessment";fresh.addEventListener("click",()=>startCompassReassessment(true,record));const option=document.createElement("div");option.className="compass-revisit-option";const copy=document.createElement("p");copy.textContent="Begin the five-step journey again without carrying forward your answers.";option.append(fresh,copy);revisit.appendChild(option);
      }
      if(reportMenu){const label=document.getElementById("compassRevisitAllowance");if(label)label.textContent=running?"Research in progress":reports.length&&data.remaining?data.remaining+" reassessment available":"";const current=container.dataset.section||"reports";reportList.hidden=current!=="reports";revisit.hidden=current!=="revisit";heading.hidden=current==="revisit";}else revisit.hidden=!reports.length||!data.remaining||running;
      if(!welcome){
        const button=document.getElementById("compassGenerateBtn"),check=document.getElementById("compassResearchConsent");
        if(button&&check&&!compassResearchBusy){
          button.disabled=running||!data.remaining||!check.checked;
          check.disabled=running||!data.remaining;
          button.dataset.blocked=running||!data.remaining?"true":"false";
          button.textContent=running?"Research in progress…":"Discover my direction →";
          const owner=document.getElementById("compassOwnerReportConsent");if(owner)owner.disabled=running||!data.remaining;
          const status=document.querySelector("#step5StudentGrid .compass-research-status");
          if(status&&running)status.textContent="Compass is researching your recommendation. You can close this page and return to My Compass without paying again.";
          else if(status&&(wasRunning||data.jobStatus==="failed"||data.jobStatus==="interrupted"))status.textContent=data.jobStatus==="failed"||data.jobStatus==="interrupted"?"The research did not finish. Your answers and report allowance are unchanged. You can select the consent options and try again.":"No report is processing. Your saved assessment is available; select the consent options to try again.";
        }
      }
      wasRunning=running;
      if(running&&(!welcome||state.step==="welcome"))setTimeout(load,4000);
    }catch(e){reconnect();}
  }
  load();
}
function compassReportBody(value,saved){
  let text=compassPlainText(value);
  const old=saved?.firstName,name=compassFirstName(saved);
  if(old&&old!==name)text=replaceCompassName(text,old,name||"you");
  return text;
}
async function saveCompassReport(){
  const saved=compassCurrentReport();
  if(!saved)return false;
  const answers={...state.answers,__step2:step2State,__step3:step3State,__step4:step4State,__step5:{...step5State,reportSaved:true},__paid:localStorage.getItem(PAYMENT_KEY)==="true"};
  const response=await fetch("../api/compass/save",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({assessmentId:state.answers.__assessmentId,answers,status:"in_progress"})});
  if(!response.ok)return false;
  step5State.reportSaved=true;persistStep5();return true;
}

function renderCompassRecommendation(grid){
  const saved=compassCurrentReport();
  function card(label,title,body,extra=""){
    const node=document.createElement("article");node.className="step5-card "+extra;
    const tag=document.createElement("span");tag.className="card-label";tag.textContent=label;
    const h=document.createElement("h2");h.textContent=compassReportBody(title,saved);
    node.append(tag,h);
    if(body){const p=document.createElement("p");p.className="compass-report-copy";p.textContent=compassReportBody(body,saved);node.appendChild(p);}
    grid.appendChild(node);return node;
  }
  if(saved){
    const first=saved.sections["RECOMMENDED DIRECTION"].split("\n").filter(x=>x.trim());
    card("YOUR RECOMMENDED DIRECTION",compassPlainText(first.shift()),first.join("\n"),"sage step5-options-card").id="compassDirectionSection";
    card("YOUR EVIDENCE","Why this direction fits you",saved.sections["WHY THIS FITS YOU"]);
    card("A VIABLE ALTERNATIVE","Another pathway worth considering",saved.sections["ALTERNATIVE PATHWAY"],"lilac");
    card("YOUR EDUCATIONAL PATHWAY","Courses and colleges",saved.sections["COURSES AND COLLEGES"],"step5-options-card").id="compassCollegeSection";
    card("YOUR ROADMAP","Your next 7, 30 and 90 days",saved.sections["YOUR ACTION PLAN"],"peach step5-options-card").id="compassActionSection";
    card("DECISION CHECKPOINT","Before you commit",saved.sections["BEFORE YOU COMMIT"],"step5-options-card");
    const sources=card("RESEARCH AND METHODOLOGY","What supports your report","Compass combines your educational evidence with AI-assisted analysis and research. Verify admissions, fees and deadlines with institutions before committing. Research date: "+saved.researchedAt.slice(0,10),"step5-options-card");
    const list=document.createElement("ol");
    saved.sources.forEach(source=>{if(!/^https?:\/\//i.test(source.url))return;const li=document.createElement("li"),link=document.createElement("a");link.href=source.url;link.textContent=compassPlainText(source.title);link.target="_blank";link.rel="noopener noreferrer";li.appendChild(link);list.appendChild(li);});
    sources.appendChild(list);
    const print=document.createElement("button");print.type="button";print.className="secondary-btn";print.id="compassPrintReport";print.textContent="Download PDF / print";
    print.addEventListener("click",()=>{
      const current=compassCurrentReport();if(!current)return;
      const win=window.open("","_blank");if(!win)return;
      win.opener=null;const doc=win.document;doc.title="My Compass Decision Report";
      const heading=doc.createElement("h1");heading.textContent=compassFirstName(current)?compassFirstName(current)+"’s Compass Decision Report":"My Compass Decision Report";doc.body.appendChild(heading);
      Object.entries(current.sections).filter(([key])=>key!=="PARENT SUMMARY").forEach(([key,value])=>{const h=doc.createElement("h2"),p=doc.createElement("p");h.textContent=key;p.textContent=compassReportBody(value,current);p.style.whiteSpace="pre-wrap";doc.body.append(h,p);});
      const foot=doc.createElement("p");foot.style.whiteSpace="pre-wrap";foot.textContent=compassSourceText(current)+"\n\nAI-assisted analysis and research. Educational guidance, not a guarantee.";doc.body.appendChild(foot);doc.body.style.cssText="font:15px/1.5 system-ui;max-width:800px;margin:30px auto;padding:20px";win.print();
    });
    const save=document.createElement("button");save.type="button";save.className="secondary-btn";save.textContent=step5State.reportSaved?"Save changes to my report":"Save my Compass report";
    const saveStatus=document.createElement("p");saveStatus.setAttribute("role","status");
    save.addEventListener("click",async()=>{
      save.disabled=true;
      try{saveStatus.textContent=await saveCompassReport()?"Your report is saved to your Compass account.":"Could not save to your account. Your report is still on this device.";}
      catch(e){saveStatus.textContent="Could not save to your account. Your report is still on this device.";}
      finally{save.disabled=false;}
    });sources.append(save,saveStatus);
    const actions=document.createElement("div");actions.className="reflection-actions";if(saved.reportId){save.remove();saveStatus.textContent="This report is saved in your Compass account.";actions.append(print);}else{actions.append(save,print);}sources.insertBefore(actions,saveStatus);
    return;
  }
  const ready=card("YOUR COMPASS","Your recommended direction is the next step.","You do not need to have a course or college in mind. Compass will use what you have shared to help you make an informed decision.","step5-options-card");
  const list=document.createElement("ul");list.className="compass-priority-list";
  ["Your recommended career direction","Why it fits your evidence","Suitable courses, colleges and an alternative pathway","Your personalised action plan"].forEach(value=>{const li=document.createElement("li");li.textContent=value;list.appendChild(li);});
  ready.appendChild(list);
  if(step5State.research){const note=document.createElement("p");note.textContent="Your previous report is outdated. Prepare a new report using your current answers.";ready.appendChild(note);}
  const consent=document.createElement("label");consent.className="compass-consent";
  const check=document.createElement("input");check.type="checkbox";check.id="compassResearchConsent";
  consent.append(check,document.createTextNode("I agree to the use of my educational responses for AI-assisted analysis and research. I have not included identifying details."));
  const ownerConsent=document.createElement("label");ownerConsent.className="compass-consent";
  const ownerCheck=document.createElement("input");ownerCheck.type="checkbox";ownerCheck.id="compassOwnerReportConsent";
  ownerConsent.append(ownerCheck,document.createTextNode("Optional: I am 18 or older and agree that The Evolve Foundation may receive a copy of the completed student and parent reports, including the student's first name and account email, for service-quality review. The Foundation retains the email copy for up to 90 days under its privacy policy. My Compass report is available even if I do not agree."));
  const button=document.createElement("button");button.type="button";button.className="primary-btn";button.id="compassGenerateBtn";button.textContent="Discover my direction →";
  const status=document.createElement("p");status.setAttribute("role","status");status.className="compass-research-status";
  button.disabled=true;
  if(compassAccountRunning){button.dataset.blocked="true";button.textContent="Checking report status…";check.disabled=true;ownerCheck.disabled=true;status.textContent="Checking your saved report. It will open automatically when ready. You can return to My Compass at any time.";}
  check.addEventListener("change",()=>{button.disabled=!check.checked||button.dataset.blocked==="true"||compassResearchBusy;});
  button.addEventListener("click",async()=>{
    if(!check.checked||compassResearchBusy||button.dataset.blocked==="true")return;
    if(state.answers.__needsRegistration===true){state.recoverOnly=false;state.authPurpose="register";state.saveReturnView="payment";show("auth");return;}
    const evidence=compassResearchEvidence(),fingerprint=JSON.stringify(evidence);
    compassResearchBusy=true;
    button.disabled=true;check.disabled=true;ownerCheck.disabled=true;button.textContent="Preparing your report…";
    status.textContent="Connecting the dots. Compass is preparing your recommendation and researching suitable educational pathways.";
    try{
      let res,result;
      try{
        res=await fetch("../api/compass/recommend",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({assessmentId:state.answers.__assessmentId,consent:true,ownerReportConsent:ownerCheck.checked,ownerReportConsentVersion:"compass-owner-report-v1",evidence,studentName:compassFirstName(),answers:compassDraftSnapshot()})});
        result=await res.json();
      }catch(e){
        // The request may have reached the server even if the browser lost its response.
        compassAccountRunning=true;
        if(state.step==="step5"&&!compassArchiveSelection)renderStep5();
        return;
      }
      if(res.status===401||res.status===409&&result.code==="ASSESSMENT_CHANGED"){
        status.textContent="Use your secure Compass link to sign in before preparing your report.";
        if(!ready.querySelector(".compass-signin")){
          const signIn=document.createElement("button");signIn.type="button";signIn.className="secondary-btn compass-signin";signIn.textContent="Save and sign in";
          signIn.addEventListener("click",()=>{state.recoverOnly=true;state.authPurpose="signin";state.saveReturnView="step5";show("auth");});ready.appendChild(signIn);
        }return;
      }
      if(res.status===202){compassAccountRunning=true;if(state.step==="step5"&&!compassArchiveSelection)renderStep5();return;}
      if(!res.ok||!result.ok)throw Error(result.message||"Compass could not prepare your report. Please try again.");
      if(!compassEvidenceMatches(fingerprint,compassResearchEvidence())){status.textContent="Your answers changed. The completed report is saved in your account.";return;}
      compassUseReport(result);
      if(state.step==="step5"&&!compassArchiveSelection)renderStep5();
    }catch(e){status.textContent=e.message||"Compass is temporarily unavailable. Your answers are safe. Please try again.";}
    finally{compassResearchBusy=false;ownerCheck.disabled=button.dataset.blocked==="true";check.disabled=button.dataset.blocked==="true";button.disabled=!check.checked||button.dataset.blocked==="true";button.textContent="Discover my direction →";}
  });
  ready.append(consent,ownerConsent,button,status);
}

async function signOutCompass(){
  if(!window.confirm("Sign out of Compass on this browser? Your saved reports remain available through your email sign-in link."))return;
  try{
    clearTimeout(compassAutoSaveTimer);
    if(!compassArchiveSelection&&!compassAccountRunning&&!compassResearchBusy&&compassAccountStudent&&["question","reflection","payment","step2","step2Summary","step3","step3Summary","step4","step4Summary","step5"].includes(state.step)){const saved=await saveCompassDraft();if(!saved&&!window.confirm("Your latest changes might be saved only on this device. Sign out and discard them?"))return;}
    const response=await fetch("../api/compass/sign-out",{method:"POST"});
    if(!response.ok)throw Error("Could not sign out.");
    [KEY,INDEX_KEY,VIEW_KEY,PAYMENT_KEY,STEP2_KEY,STEP3_KEY,STEP4_KEY,STEP5_KEY].forEach(key=>localStorage.removeItem(key));
    location.replace("app.html");
  }catch(e){window.alert("Could not sign out. Please try again.");}
}
function init(){

  document.getElementById("saveBtn").hidden=true;

  const params=new URLSearchParams(
    window.location.search
  );

  document.getElementById("followupInput").addEventListener("input",event=>{const q=QUESTIONS[state.index];if(q?.followup){state.answers[q.key+"_example"]=event.target.value;persist();}});
  const saved=compassCurrentReport();
  const input=document.getElementById("welcomeStudentName");
  input.addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();start();}});
  input.addEventListener("input",()=>{document.getElementById("welcomeNameError").textContent="";});
  const viewButton=document.getElementById("viewSavedCompassBtn");
  if(viewButton){viewButton.classList.add("hidden");}
  const signIn=document.getElementById("compassSignInBtn");signIn.addEventListener("click",()=>{state.recoverOnly=true;state.authPurpose="signin";state.saveReturnView="welcome";show("auth");});
  const localResume=document.getElementById("compassLocalResume");const hasDraft=Boolean(state.answers.__studentName)&&!saved;
  localResume.hidden=!hasDraft;
  if(hasDraft){document.getElementById("compassLocalResumeCopy").textContent="Continue "+state.answers.__studentName+"’s assessment on this browser. No email is needed for the free reflection.";document.getElementById("compassLocalResumeBtn").addEventListener("click",()=>resumeFromSavedCompass());}
  document.getElementById("authBackBtn").addEventListener("click",()=>{const view=state.authPurpose==="register"?"reflection":state.saveReturnView||"welcome";state.recoverOnly=false;state.authPurpose="";if(view==="reflection")buildReflection();show(view);});
  const reload=performance.getEntriesByType("navigation")[0]?.type==="reload";
  if(params.get("checkout")==="1"&&state.answers.__compass_view==="payment"&&state.answers.__paid!==true){localStorage.removeItem(PAYMENT_KEY);resumeFromSavedCompass();return;}
  if(params.get("resume")==="1"){
    if(params.get("verified")==="1"||!state.answers.__studentName||!state.answers.__assessmentId)restoreCompassAccount();
    else resumeCompassReport();
    return;
  }
  if(reload&&state.answers.__studentName){resumeFromSavedCompass();return;}
  show("welcome");

}

init();
