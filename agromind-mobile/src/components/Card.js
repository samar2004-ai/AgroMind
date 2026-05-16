/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\components\Card.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import React from 'react';
import { View } from 'react-native';

// JURY-FUNC: Orchestre la logique metier pour: card.
const Card = ({ children, className = "", style = {} }) => (
  <View 
    className={`bg-smartCard border border-smartCardBorder rounded-3xl overflow-hidden ${className}`}
    style={style}
  >
    {children}
  </View>
);

export default Card;


