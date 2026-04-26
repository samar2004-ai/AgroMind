import React from 'react';
import { View } from 'react-native';

const Card = ({ children, className = "", style = {} }) => (
  <View 
    className={`bg-smartCard border border-smartCardBorder rounded-3xl overflow-hidden ${className}`}
    style={style}
  >
    {children}
  </View>
);

export default Card;
