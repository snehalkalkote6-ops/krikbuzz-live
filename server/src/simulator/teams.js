// Simulated fictional player lineups for the demo match teams (no real cricketers)
const TEAM_LINEUPS = {
  'Midnight XI': [
    'Aarav Sen',
    'Rohan Kulkarni',
    'Kabir Nair',
    'Devansh Patel',
    'Ishan Verma',
    'Neel Deshmukh',
    'Vikram Joshi',
    'Arjun Rao',
    'Siddharth Menon',
    'Pranav Iyer',
    'Harsh Gupta',
  ],
  'Teal Strikers': [
    'Zain Malik',
    'Karan Malhotra',
    'Tanmay Bose',
    'Nikhil Kapoor',
    'Omkar Shetty',
    'Yashwant Nair',
    'Rishi Chawla',
    'Samarth Jain',
    'Varun Bhat',
    'Anirudh Das',
    'Kunal Saxena',
  ],
};

export function getLineup(teamName) {
  const lineup = TEAM_LINEUPS[teamName];
  if (lineup) {
    return [...lineup];
  }
  return Array.from({ length: 11 }, (_, index) => `Player ${index + 1}`);
}
