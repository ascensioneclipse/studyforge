// NCERT chapter lists (rationalised syllabus). Students can also type any chapter or topic by hand,
// so classes and subjects not listed here still work.
const s = str => str.split(';').map(x => x.trim());
export const SYLLABUS = {
  '6': {
    Science: s('The Wonderful World of Science; Diversity in the Living World; Mindful Eating: A Path to a Healthy Body; Exploring Magnets; Measurement of Length and Motion; Materials Around Us; Temperature and its Measurement; A Journey through States of Water; Methods of Separation in Everyday Life; Living Creatures: Exploring their Characteristics; Nature\'s Treasures; Beyond Earth'),
    Maths: s('Patterns in Mathematics; Lines and Angles; Number Play; Data Handling and Presentation; Prime Time; Perimeter and Area; Fractions; Playing with Constructions; Symmetry; The Other Side of Zero'),
    'Social Science': s('Locating Places on the Earth; Oceans and Continents; Landforms and Life; Timeline and Sources of History; India, That Is Bharat; The Beginnings of Indian Civilisation; India\'s Cultural Roots; Unity in Diversity, or \'Many in the One\'; Family and Community; Grassroots Democracy – Part 1: Governance; Grassroots Democracy – Part 2: Local Government in Rural Areas; Grassroots Democracy – Part 3: Local Government in Urban Areas; The Value of Work; Economic Activities Around Us'),
  },
  '9': {
    Science: s('Matter in Our Surroundings; Is Matter Around Us Pure?; Atoms and Molecules; Structure of the Atom; The Fundamental Unit of Life; Tissues; Motion; Force and Laws of Motion; Gravitation; Work and Energy; Sound; Improvement in Food Resources'),
    Maths: s('Number Systems; Polynomials; Coordinate Geometry; Linear Equations in Two Variables; Introduction to Euclid\'s Geometry; Lines and Angles; Triangles; Quadrilaterals; Circles; Heron\'s Formula; Surface Areas and Volumes; Statistics'),
    'SST – History': s('The French Revolution; Socialism in Europe and the Russian Revolution; Nazism and the Rise of Hitler; Forest Society and Colonialism; Pastoralists in the Modern World'),
    'SST – Geography': s('India – Size and Location; Physical Features of India; Drainage; Climate; Natural Vegetation and Wildlife; Population'),
    'SST – Political Science': s('What is Democracy? Why Democracy?; Constitutional Design; Electoral Politics; Working of Institutions; Democratic Rights'),
    'SST – Economics': s('The Story of Village Palampur; People as Resource; Poverty as a Challenge; Food Security in India'),
  },
  '10': {
    Science: s('Chemical Reactions and Equations; Acids, Bases and Salts; Metals and Non-metals; Carbon and its Compounds; Life Processes; Control and Coordination; How do Organisms Reproduce?; Heredity; Light – Reflection and Refraction; The Human Eye and the Colourful World; Electricity; Magnetic Effects of Electric Current; Our Environment'),
    Maths: s('Real Numbers; Polynomials; Pair of Linear Equations in Two Variables; Quadratic Equations; Arithmetic Progressions; Triangles; Coordinate Geometry; Introduction to Trigonometry; Some Applications of Trigonometry; Circles; Areas Related to Circles; Surface Areas and Volumes; Statistics; Probability'),
    'SST – History': s('The Rise of Nationalism in Europe; Nationalism in India; The Making of a Global World; The Age of Industrialisation; Print Culture and the Modern World'),
    'SST – Geography': s('Resources and Development; Forest and Wildlife Resources; Water Resources; Agriculture; Minerals and Energy Resources; Manufacturing Industries; Lifelines of National Economy'),
    'SST – Political Science': s('Power Sharing; Federalism; Gender, Religion and Caste; Political Parties; Outcomes of Democracy'),
    'SST – Economics': s('Development; Sectors of the Indian Economy; Money and Credit; Globalisation and the Indian Economy; Consumer Rights'),
  },
  '11': {
    Physics: s('Units and Measurements; Motion in a Straight Line; Motion in a Plane; Laws of Motion; Work, Energy and Power; System of Particles and Rotational Motion; Gravitation; Mechanical Properties of Solids; Mechanical Properties of Fluids; Thermal Properties of Matter; Thermodynamics; Kinetic Theory; Oscillations; Waves'),
    Chemistry: s('Some Basic Concepts of Chemistry; Structure of Atom; Classification of Elements and Periodicity in Properties; Chemical Bonding and Molecular Structure; Thermodynamics; Equilibrium; Redox Reactions; Organic Chemistry – Some Basic Principles and Techniques; Hydrocarbons'),
    Maths: s('Sets; Relations and Functions; Trigonometric Functions; Complex Numbers and Quadratic Equations; Linear Inequalities; Permutations and Combinations; Binomial Theorem; Sequences and Series; Straight Lines; Conic Sections; Introduction to Three Dimensional Geometry; Limits and Derivatives; Statistics; Probability'),
    Biology: s('The Living World; Biological Classification; Plant Kingdom; Animal Kingdom; Morphology of Flowering Plants; Anatomy of Flowering Plants; Structural Organisation in Animals; Cell: The Unit of Life; Biomolecules; Cell Cycle and Cell Division; Photosynthesis in Higher Plants; Respiration in Plants; Plant Growth and Development; Breathing and Exchange of Gases; Body Fluids and Circulation; Excretory Products and their Elimination; Locomotion and Movement; Neural Control and Coordination; Chemical Coordination and Integration'),
  },
  '12': {
    Physics: s('Electric Charges and Fields; Electrostatic Potential and Capacitance; Current Electricity; Moving Charges and Magnetism; Magnetism and Matter; Electromagnetic Induction; Alternating Current; Electromagnetic Waves; Ray Optics and Optical Instruments; Wave Optics; Dual Nature of Radiation and Matter; Atoms; Nuclei; Semiconductor Electronics'),
    Chemistry: s('Solutions; Electrochemistry; Chemical Kinetics; The d- and f-Block Elements; Coordination Compounds; Haloalkanes and Haloarenes; Alcohols, Phenols and Ethers; Aldehydes, Ketones and Carboxylic Acids; Amines; Biomolecules'),
    Maths: s('Relations and Functions; Inverse Trigonometric Functions; Matrices; Determinants; Continuity and Differentiability; Application of Derivatives; Integrals; Application of Integrals; Differential Equations; Vector Algebra; Three Dimensional Geometry; Linear Programming; Probability'),
    Biology: s('Sexual Reproduction in Flowering Plants; Human Reproduction; Reproductive Health; Principles of Inheritance and Variation; Molecular Basis of Inheritance; Evolution; Human Health and Disease; Microbes in Human Welfare; Biotechnology: Principles and Processes; Biotechnology and its Applications; Organisms and Populations; Ecosystem; Biodiversity and Conservation'),
  },
};
export const LEVELS = ['CBSE', 'ICSE / ISC', 'State board', 'JEE Main', 'NEET-UG', 'College', 'Other'];
