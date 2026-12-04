const getDates = () => {
  const currentEndDate = new Date();
  const currentStartDate = new Date(currentEndDate);
  currentStartDate.setDate(currentStartDate.getDate() - 30);

  const pastEndDate = new Date(currentStartDate);
  pastEndDate.setDate(pastEndDate.getDate() - 1);

  const pastStartDate = new Date(pastEndDate);
  pastStartDate.setDate(pastEndDate.getDate() - 30);

  return {
    currentStartDate,
    currentEndDate,
    pastStartDate,
    pastEndDate,
  };
};

export default getDates;
