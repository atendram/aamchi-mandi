window.MANDI = {
  categories: [
    {id:'vegetables',name:'Vegetables',caption:'Everyday goodness',image:'tomatoes.jpg',tone:'peach'},
    {id:'fruits',name:'Fruits',caption:'A little natural sweetness',image:'oranges.jpg',tone:'yellow'},
    {id:'greens',name:'Leafy greens',caption:'Your daily dose of green',image:'greens.jpg',tone:'mint'},
    {id:'seasonal',name:'Seasonal favourites',caption:'At their lovely best',image:'carrots.jpg',tone:'pink'},
    {id:'baskets',name:'Family baskets',caption:'A little of everything',images:['tomatoes.jpg','potatoes.jpg','greens.jpg'],tone:'sand'},
    {id:'kits',name:'Meal combos & kits',caption:'Less prep, more possibilities',images:['carrots.jpg','tomatoes.jpg','potatoes.jpg'],tone:'lavender'}
  ],
  products: [
    {id:'tomato',name:'Fresh tomatoes',local:'लाल टोमॅटो',category:'vegetables',image:'tomatoes.jpg',price:40,weights:[0.5,1],tag:'Everyday favourite',detail:'Bright, juicy tomatoes for your everyday sabzi, dal and a lovely fresh salad.',storage:'Keep in a cool, dry place. Refrigerate once fully ripe.',tone:'peach'},
    {id:'banana',name:'Sweet bananas',local:'गोड केळी',category:'fruits',image:'bananas.jpg',price:60,weights:[0.5,1],tag:'Naturally sweet',detail:'A familiar breakfast favourite and an easy snack for little and big appetites.',storage:'Store at room temperature, away from direct sunlight.',tone:'yellow'},
    {id:'carrot',name:'Crunchy carrots',local:'ताजी गाजरं',category:'vegetables',image:'carrots.jpg',price:60,weights:[0.25,0.5,1],tag:'In season',seasonal:true,detail:'Crisp, colourful carrots for warming soups, a quick stir-fry or your favourite halwa.',storage:'Refrigerate in a breathable bag and wash just before use.',tone:'peach'},
    {id:'greens',name:'Leafy salad mix',local:'ताज्या पालेभाज्या',category:'greens',image:'greens.jpg',price:120,weights:[0.25,0.5],tag:'A little green goodness',detail:'A bright mix of tender greens to add a fresh touch to your daily meals.',storage:'Refrigerate, keep dry and use soon for the best texture.',tone:'mint'},
    {id:'orange',name:'Juicy oranges',local:'रसाळ संत्री',category:'fruits',image:'oranges.jpg',price:100,weights:[0.5,1],tag:'Seasonal sunshine',seasonal:true,detail:'Sweet, tangy oranges that bring a little sunshine to your fruit bowl.',storage:'Store in a cool, airy place or refrigerate to keep longer.',tone:'yellow'},
    {id:'potato',name:'Everyday potatoes',local:'ताजे बटाटे',category:'vegetables',image:'potatoes.jpg',price:30,weights:[0.5,1,2],tag:'Kitchen essential',detail:'The dependable everyday favourite. Mash, roast or add to a comforting home-style sabzi.',storage:'Store in a cool, dark, well-ventilated place, away from onions.',tone:'sand'},
    {id:'family',name:'The family tokri',local:'आपल्या परिवारासाठी',category:'baskets',images:['tomatoes.jpg','carrots.jpg','potatoes.jpg','greens.jpg'],price:249,weights:[1],unit:'basket',tag:'A weeknight helper',detail:'A sample family selection with 500 g tomatoes, 500 g carrots, 1 kg potatoes and 250 g leafy greens. Enough variety to get your weekly cooking started.',storage:'Separate the greens and carrots for refrigeration; store potatoes in a cool, dark place.',tone:'mint'},
    {id:'sabzi-kit',name:'Everyday sabzi kit',local:'आज काय शिजवायचं?',category:'kits',images:['carrots.jpg','potatoes.jpg','tomatoes.jpg'],price:99,weights:[1],unit:'kit',tag:'Made for home cooking',detail:'A sample mix of 250 g carrots, 500 g potatoes and 250 g tomatoes. Add your favourite masala for a simple, satisfying sabzi.',storage:'Refrigerate carrots and ripe tomatoes; keep potatoes cool and dry.',tone:'peach'}
  ]
};
